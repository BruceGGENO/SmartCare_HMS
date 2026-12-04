namespace SmartCare.API.Extensions;

public static class PaginationExtensions
{
    public static IReadOnlyList<T> ApplyOptionalPagination<T>(
        this IReadOnlyList<T> items,
        HttpResponse response,
        int? page,
        int? pageSize)
    {
        response.Headers["X-Total-Count"] = items.Count.ToString();

        if (!page.HasValue && !pageSize.HasValue)
        {
            return items;
        }

        var safePage = Math.Max(1, page ?? 1);
        var safeSize = Math.Clamp(pageSize ?? 50, 1, 200);
        return items.Skip((safePage - 1) * safeSize).Take(safeSize).ToList();
    }
}
