FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["HelpdeskAPI.csproj", "./"]
RUN dotnet restore "HelpdeskAPI.csproj"

COPY . .
RUN dotnet publish "HelpdeskAPI.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "HelpdeskAPI.dll"]
