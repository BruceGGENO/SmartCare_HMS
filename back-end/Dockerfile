FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY SmartCare.Domain/SmartCare.Domain.csproj SmartCare.Domain/
COPY SmartCare.Application/SmartCare.Application.csproj SmartCare.Application/
COPY SmartCare.Infrastructure/SmartCare.Infrastructure.csproj SmartCare.Infrastructure/
COPY SmartCare.API/SmartCare.API.csproj SmartCare.API/
RUN dotnet restore SmartCare.API/SmartCare.API.csproj

COPY . .
RUN dotnet publish SmartCare.API/SmartCare.API.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "SmartCare.API.dll"]
