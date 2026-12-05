using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Infrastructure.Data;

namespace SmartCare.Infrastructure.Storage;

public sealed class LocalFileStorage : IFileStorage
{
    private static readonly byte[] MagicHeader = "SCENC1"u8.ToArray();
    private const int NonceSize = 12;
    private const int TagSize = 16;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".jpg", ".jpeg", ".png"
    };

    private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png"
    };

    private readonly ISqlExecutor _sql;
    private readonly string _rootPath;
    private readonly int _maxFileBytes;
    private readonly byte[]? _encryptionKey;

    public LocalFileStorage(ISqlExecutor sql, string rootPath, int maxFileBytes, string? encryptionSecret = null)
    {
        _sql = sql;
        _rootPath = rootPath;
        _maxFileBytes = maxFileBytes;
        _encryptionKey = string.IsNullOrWhiteSpace(encryptionSecret)
            ? null
            : SHA256.HashData(Encoding.UTF8.GetBytes(encryptionSecret));
        Directory.CreateDirectory(_rootPath);
    }

    public async Task<StoredDocument> SaveAsync(
        Stream content,
        string originalFileName,
        string contentType,
        string? entityType,
        string? entityId,
        string? uploadedByUserId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);

        var safeName = Path.GetFileName(originalFileName);
        if (string.IsNullOrWhiteSpace(safeName))
            throw new ArgumentException("A file name is required.", nameof(originalFileName));

        var extension = Path.GetExtension(safeName);
        if (!AllowedExtensions.Contains(extension))
            throw new ArgumentException("Only PDF, JPG and PNG files are allowed.", nameof(originalFileName));

        if (string.IsNullOrWhiteSpace(contentType) || !AllowedContentTypes.Contains(contentType))
            throw new ArgumentException("File type is not allowed.", nameof(contentType));

        if (content.CanSeek && content.Length > _maxFileBytes)
            throw new ArgumentException($"File exceeds the {_maxFileBytes / (1024 * 1024)} MB limit.", nameof(content));

        var documentId = Guid.NewGuid();
        var storedFileName = documentId.ToString("N") + extension.ToLowerInvariant();
        var fullPath = Path.Combine(_rootPath, storedFileName);

        var sizeBytes = 0;
        try
        {
            await using var memory = new MemoryStream();
            var buffer = new byte[81920];
            int read;
            while ((read = await content.ReadAsync(buffer.AsMemory(0, buffer.Length), cancellationToken)) > 0)
            {
                sizeBytes += read;
                if (sizeBytes > _maxFileBytes)
                    throw new ArgumentException($"File exceeds the {_maxFileBytes / (1024 * 1024)} MB limit.", nameof(content));

                await memory.WriteAsync(buffer.AsMemory(0, read), cancellationToken);
            }

            if (sizeBytes == 0)
                throw new ArgumentException("The uploaded file is empty.", nameof(content));

            var plaintext = memory.ToArray();
            await using (var file = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                if (_encryptionKey is not null)
                {
                    var nonce = RandomNumberGenerator.GetBytes(NonceSize);
                    var tag = new byte[TagSize];
                    var ciphertext = new byte[plaintext.Length];
                    using var aes = new AesGcm(_encryptionKey, TagSize);
                    aes.Encrypt(nonce, plaintext, ciphertext, tag);

                    await file.WriteAsync(MagicHeader, cancellationToken);
                    await file.WriteAsync(nonce, cancellationToken);
                    await file.WriteAsync(tag, cancellationToken);
                    await file.WriteAsync(ciphertext, cancellationToken);
                }
                else
                {
                    await file.WriteAsync(plaintext, cancellationToken);
                }
            }

            var document = new StoredDocument
            {
                DocumentId = documentId,
                OriginalFileName = Truncate(safeName, 255) ?? safeName,
                ContentType = contentType,
                SizeBytes = sizeBytes,
                StoredFileName = storedFileName,
                EntityType = Truncate(entityType, 100),
                EntityId = Truncate(entityId, 64),
                UploadedByUserId = Truncate(uploadedByUserId, 64),
                UploadedAtUtc = DateTimeOffset.UtcNow
            };

            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_InsertDocument",
                new Dictionary<string, object?>
                {
                    ["DocumentId"] = document.DocumentId,
                    ["OriginalFileName"] = document.OriginalFileName,
                    ["ContentType"] = document.ContentType,
                    ["SizeBytes"] = document.SizeBytes,
                    ["StoredFileName"] = document.StoredFileName,
                    ["EntityType"] = document.EntityType,
                    ["EntityId"] = document.EntityId,
                    ["UploadedByUserId"] = document.UploadedByUserId,
                    ["UploadedAtUtc"] = document.UploadedAtUtc
                },
                cancellationToken);

            return document;
        }
        catch
        {
            if (File.Exists(fullPath))
                File.Delete(fullPath);
            throw;
        }
    }

    public async Task<StoredDocument?> GetMetadataAsync(Guid documentId, CancellationToken cancellationToken = default)
    {
        var rows = await _sql.QueryAsync(
            "dbo.sp_GetDocumentById",
            Map,
            new Dictionary<string, object?> { ["DocumentId"] = documentId },
            cancellationToken);

        return rows.Count == 0 ? null : rows[0];
    }

    public async Task<Stream> OpenReadAsync(Guid documentId, CancellationToken cancellationToken = default)
    {
        var metadata = await GetMetadataAsync(documentId, cancellationToken)
            ?? throw new FileNotFoundException("Document was not found.", documentId.ToString());

        var fullPath = Path.Combine(_rootPath, metadata.StoredFileName);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Document file is missing from disk.", fullPath);

        var bytes = await File.ReadAllBytesAsync(fullPath, cancellationToken);
        if (_encryptionKey is not null &&
            bytes.Length >= MagicHeader.Length + NonceSize + TagSize &&
            bytes.AsSpan(0, MagicHeader.Length).SequenceEqual(MagicHeader))
        {
            var offset = MagicHeader.Length;
            var nonce = bytes.AsSpan(offset, NonceSize);
            offset += NonceSize;
            var tag = bytes.AsSpan(offset, TagSize);
            offset += TagSize;
            var ciphertext = bytes.AsSpan(offset);
            var plaintext = new byte[ciphertext.Length];

            using var aes = new AesGcm(_encryptionKey, TagSize);
            aes.Decrypt(nonce, ciphertext, tag, plaintext);
            return new MemoryStream(plaintext, writable: false);
        }

        return new MemoryStream(bytes, writable: false);
    }

    private static StoredDocument Map(DbDataReader record) => new()
    {
        DocumentId = record.Get<Guid>("DocumentId"),
        OriginalFileName = record.Get<string>("OriginalFileName"),
        ContentType = record.Get<string>("ContentType"),
        SizeBytes = record.Get<int>("SizeBytes"),
        StoredFileName = record.Get<string>("StoredFileName"),
        EntityType = record.GetStringOrNull("EntityType"),
        EntityId = record.GetStringOrNull("EntityId"),
        UploadedByUserId = record.GetStringOrNull("UploadedByUserId"),
        UploadedAtUtc = record.GetValue(record.GetOrdinal("UploadedAtUtc")) is DateTimeOffset dto
            ? dto
            : DateTimeOffset.UtcNow
    };

    private static string? Truncate(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        value = value.Trim();
        return value.Length <= max ? value : value[..max];
    }
}
