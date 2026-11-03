---

### Proyecto 2: `dotnet-helpdesk-api`
* **Tecnologías:** C#, .NET 10, Entity Framework Core, SQL Server, Swagger UI.
* **Repositorio sugerido:** `dotnet-helpdesk-api`

**`README.md` listo para copiar en la raíz del proyecto:**

```markdown
# 🛠️ System Helpdesk IT & Soporte N2 (.NET 10 & SQL Server)

Web API de nivel corporativo para la gestión del ciclo de vida de incidentes técnicos y escalamiento a soporte de Nivel 2.

## 🛠️ Tecnologías Utilizadas
* **Lenguaje:** C# (.NET 10)
* **ORM:** Entity Framework Core (Code First)
* **Base de Datos:** Microsoft SQL Server
* **Documentación:** Swagger / OpenAPI
* **Monitoreo:** Web Dashboard Dashboard integrado

## 🚀 Funcionalidades
- Creación, seguimiento y cierre de tickets de soporte IT.
- Reglas de negocio para derivación y asignación a especialistas N2.
- Consultas optimizadas con LINQ e índices relacionales.
- Configuración de políticas CORS y middlewares globales.

## ⚙️ Ejecución del Proyecto
```bash
dotnet restore
dotnet ef database update
dotnet run