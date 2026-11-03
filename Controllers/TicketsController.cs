using HelpdeskAPI.Data;
using HelpdeskAPI.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HelpdeskAPI.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class TicketsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TicketsController(AppDbContext context)
        {
            _context = context;
        }

        // 1. LEER TODOS (GET: api/tickets)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Ticket>>> GetTickets()
        {
            return await _context.Tickets.ToListAsync();
        }

        // 2. LEER POR ID (GET: api/tickets/5)
        [HttpGet("{id}")]
        public async Task<ActionResult<Ticket>> GetTicket(int id)
        {
            var ticket = await _context.Tickets.FindAsync(id);
            if (ticket == null) return NotFound("Ticket no encontrado.");
            return ticket;
        }

        // 3. CREAR TICKET (POST: api/tickets)
        [HttpPost]
        public async Task<ActionResult<Ticket>> PostTicket(Ticket ticket)
        {
            ticket.FechaCreacion = DateTime.Now;
            ticket.Estado = EstadoTicket.Abierto;

            _context.Tickets.Add(ticket);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetTicket), new { id = ticket.Id }, ticket);
        }

        // 4. ACTUALIZAR (PUT: api/tickets/5)
        [HttpPut("{id}")]
        public async Task<IActionResult> PutTicket(int id, Ticket ticket)
        {
            if (id != ticket.Id) return BadRequest("El ID no coincide.");

            _context.Entry(ticket).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!_context.Tickets.Any(e => e.Id == id))
                    return NotFound("El ticket ya no existe.");
                throw;
            }

            return NoContent();
        }

        // 5. REGLA DE NEGOCIO: ESCALAR A NIVEL 2 (PUT: api/tickets/5/escalar)
        [HttpPut("{id}/escalar")]
        public async Task<IActionResult> EscalarANivel2(int id, [FromBody] string especialista)
        {
            var ticket = await _context.Tickets.FindAsync(id);
            if (ticket == null) return NotFound("Ticket no encontrado.");

            ticket.Estado = EstadoTicket.EscaladoNivel2;
            ticket.UsuarioAsignado = especialista;
            ticket.Prioridad = PrioridadTicket.Alta;

            await _context.SaveChangesAsync();

            return Ok(new { mensaje = $"Ticket #{id} escalado exitosamente a Nivel 2.", ticket });
        }

        // 6. ELIMINAR (DELETE: api/tickets/5)
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteTicket(int id)
        {
            var ticket = await _context.Tickets.FindAsync(id);
            if (ticket == null) return NotFound("Ticket no encontrado.");

            _context.Tickets.Remove(ticket);
            await _context.SaveChangesAsync();

            return NoContent();
        }
    }
}