namespace HelpdeskAPI.Models
{
    public enum EstadoTicket
    {
        Abierto,
        EnProceso,
        EscaladoNivel2,
        Resuelto,
        Cerrado
    }

    public enum PrioridadTicket
    {
        Baja,
        Media,
        Alta,
        Critica
    }

    public class Ticket
    {
        public int Id { get; set; }
        public string Titulo { get; set; } = string.Empty;
        public string Descripcion { get; set; } = string.Empty;
        public DateTime FechaCreacion { get; set; } = DateTime.Now;
        public EstadoTicket Estado { get; set; } = EstadoTicket.Abierto;
        public PrioridadTicket Prioridad { get; set; } = PrioridadTicket.Media;
        public string? UsuarioAsignado { get; set; }
    }
}