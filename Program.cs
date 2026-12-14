using System.Text.Json.Serialization;
using HelpdeskAPI.Data;
using HelpdeskAPI.Models;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// 1. Configurar puerto dinÃ¡mico para contenedores (Render)
var port = Environment.GetEnvironmentVariable("PORT") ?? "8080";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// 2. Configurar polÃ­tica de CORS abierta para frontends externos
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader());
});

// 3. Registrar DbContext con SQLite
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=helpdesk.db";
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(connectionString));

// 4. Controladores REST con soporte de enums como texto y Swagger
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

// 5. Inicializar base de datos SQLite y cargar tickets de prueba si estÃ¡ vacÃ­a
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();

    if (!db.Tickets.Any())
    {
        db.Tickets.AddRange(
            new Ticket
            {
                Titulo = "Falla de conectividad VPN Sucursal Linares",
                Descripcion = "Usuarios administrativos reportan pÃ©rdida intermitente de tÃºnel IPsec hacia servidor central.",
                FechaCreacion = DateTime.UtcNow.AddHours(-5),
                Estado = EstadoTicket.EscaladoNivel2,
                Prioridad = PrioridadTicket.Alta,
                UsuarioAsignado = "Bastian Contreras"
            },
            new Ticket
            {
                Titulo = "Error de sincronizaciÃ³n en terminal POS Caja 3",
                Descripcion = "El servicio local de facturaciÃ³n devuelve timeout al consultar inventario.",
                FechaCreacion = DateTime.UtcNow.AddHours(-2),
                Estado = EstadoTicket.EnProceso,
                Prioridad = PrioridadTicket.Critica,
                UsuarioAsignado = "Carlos Mendoza"
            },
            new Ticket
            {
                Titulo = "Solicitud de alta de cuenta y permisos ERP",
                Descripcion = "Crear credenciales de acceso para nuevo analista de logÃ­stica.",
                FechaCreacion = DateTime.UtcNow.AddMinutes(-45),
                Estado = EstadoTicket.Abierto,
                Prioridad = PrioridadTicket.Media,
                UsuarioAsignado = null
            },
            new Ticket
            {
                Titulo = "ActualizaciÃ³n de certificado SSL portal interno",
                Descripcion = "RenovaciÃ³n preventiva de certificado en servidor web IIS.",
                FechaCreacion = DateTime.UtcNow.AddDays(-1),
                Estado = EstadoTicket.Resuelto,
                Prioridad = PrioridadTicket.Baja,
                UsuarioAsignado = "Bastian Contreras"
            }
        );
        db.SaveChanges();
    }
}

// 6. Habilitar Swagger en todos los entornos y servirlo en la raÃ­z "/"
app.UseSwagger();
app.UseSwaggerUI(options =>
{
    options.SwaggerEndpoint("/swagger/v1/swagger.json", "Helpdesk API .NET 10 v1");
    options.RoutePrefix = string.Empty;
});

app.UseCors("AllowAll");

if (app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseAuthorization();
app.MapGet("/", () => Results.Redirect("/index.html")).ExcludeFromDescription();
app.MapControllers();

app.Run();
