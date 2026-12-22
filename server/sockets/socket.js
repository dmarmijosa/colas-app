const { io } = require('../server');
const { TicketControl } = require('../classes/ticket-control');

const ticketControl = new TicketControl();

io.on('connection', (client) => {
    client.on('siguienteTicket', (payload, acknowledge) => {
        if (typeof acknowledge !== 'function') {
            return;
        }

        acknowledge(ticketControl.siguiente());
    });

    client.emit('estadoActual', {
        actual: ticketControl.getUltimoTicket(),
        ultimos4: ticketControl.getUltimos4()
    });

    client.on('atenderTicket', (payload, acknowledge) => {
        if (typeof acknowledge !== 'function') {
            return;
        }

        const desk = payload && payload.escritorio;
        if (
            !['string', 'number'].includes(typeof desk) ||
            !/^\d+$/.test(String(desk).trim()) ||
            !Number.isSafeInteger(Number(desk)) ||
            Number(desk) <= 0
        ) {
            return acknowledge({
                err: true,
                mensaje: 'El escritorio debe ser un entero positivo'
            });
        }

        const normalizedDesk = typeof desk === 'string' ? desk.trim() : desk;
        const attendedTicket = ticketControl.atenderTicket(normalizedDesk);
        acknowledge(attendedTicket);

        if (attendedTicket !== 'No hay tickets') {
            client.broadcast.emit('ultimos4', {
                ultimos4: ticketControl.getUltimos4()
            });
        }
    });
});
