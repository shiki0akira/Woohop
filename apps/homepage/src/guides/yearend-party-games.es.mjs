// «Juegos para la cena de empresa» – versión en español (2026-12-14, reescrita desde zh-TW, no traducida frase a frase). Estructura: src/guides.mjs.
// Nombres de juegos y botones como en las páginas en español (Bingo a lo loco, Juego de timbre, Mímica en cadena, Adivina el número). Tuteo como en el resto del sitio.
export default {
  "min": 5,
  "title": "Juegos para la cena de empresa: uno para el sorteo, el escenario y las mesas",
  "desc": "Bingo con premios, concurso con pulsador, mímica en cadena y Adivina el número: los 4 juegos más fáciles de dirigir en la cena de empresa, con número de personas, duración y consejos.",
  "h1": "Juegos para la cena de empresa: 4 fáciles para el sorteo, el escenario y las mesas",
  "seoTitle": "Juegos para la cena de empresa de Navidad: 4 ideas fáciles (sorteo, escenario, mesas) | Woohop",
  "seoDesc": "¿Qué jugar en la cena de empresa de Navidad? 4 ideas fáciles: Bingo a lo loco para el sorteo, un concurso con pulsador en el escenario, Mímica en cadena para enfrentar equipos y Adivina el número en las mesas. Con número de personas, duración, preparación y consejos. Sin app, solo escanear un código QR.",
  "lead": [
    "La escena típica de la cena de empresa: alguien se esfuerza en el escenario para animar, y en cada mesa se come, se charla y se mira el móvil. Casi nunca es que la gente no quiera jugar: es que el juego no encaja con el sitio. En un salón de cien personas, un juego pequeño no se ve desde el fondo.",
    "Así que aquí no hay una lista larga, solo **los 4 juegos más fáciles de dirigir**: uno para el sorteo, uno para el escenario, un duelo de equipos y uno para las mesas. Todos son juegos web gratuitos de Woohop: sin app y sin registro."
  ],
  "blocks": [
    { "h2": "De un vistazo" },
    {
      "table": {
        "head": ["Juego", "Personas", "Duración", "Momento", "Necesitas"],
        "rows": [
          ["yearend-bingo", "2–40", "20–30 min", "Sorteo", "Un portátil con proyector + un móvil por persona"],
          ["buzzer", "2–50", "Aprox. 1 min por pregunta", "Escenario", "Un móvil por persona, pantalla de quien presenta proyectada"],
          ["charades-relay", "3–10 por equipo", "3–15 min por equipo", "Duelo de equipos", "Un móvil para quien presenta"],
          ["password", "3–20", "2–5 min la partida", "Mesas", "Un móvil por mesa"]
        ]
      }
    },
    {
      "p": "Si solo eliges uno, que sea **Bingo a lo loco**: los premios se van a repartir igualmente, así que convierte el sorteo en un juego para todo el salón, sin añadir otro hueco al programa."
    },

    { "h2": "Sorteo: Bingo a lo loco" },
    {
      "p": "En un sorteo normal, alguien saca papelitos, quien gana sube al escenario y el resto espera. Bingo a lo loco lo convierte en bingo: cada persona tiene su propio cartón en el móvil y, cuanto antes cantes línea, mejor premio. Desde la primera bola, todo el salón juega."
    },
    {
      "game": "yearend-bingo",
      "need": "2–40 personas · 20–30 min · un portátil con proyector para quien presenta + un móvil por persona",
      "p": [
        "El portátil de quien presenta es la pantalla grande: saca las bolas y muestra a quién le falta solo una casilla. Cada móvil es un cartón de 5×5, y cada uno marca sus números cuando salen. Además de las bolas con número hay **bolas especiales** (la bola de la suerte regala una casilla a todos, la bola bomba hace explotar una, la bola de intercambio hace que dos personas se cambien el cartón entero…) y **un minijuego cada 5 bolas**. Quien gana marca la casilla que quiera, así que quien va por detrás aún puede remontar."
      ],
      "steps": [
        "**Abre la sala y pon los premios**: en el portátil, abre [Bingo a lo loco](game:yearend-bingo), escribe los premios del mejor al más pequeño y elige cuántas líneas hacen falta para cantar bingo (de 1 a 3, 2 por defecto). Sin bolas especiales: «Clásico».",
        "**Todos escanean**: conecta el portátil al proyector. La gente escanea el código QR de la pantalla grande, pone un apodo y recibe su cartón.",
        "**Saca y marca**: quien presenta saca bolas con el botón de abajo a la derecha (o la barra espaciadora). Cada uno toca el número en su cartón. Cuando a alguien le falta una casilla, su nombre se ilumina en la pantalla grande.",
        "**Pulsa «¡Bingo!»**: cuanto antes, mejor premio. Si varias personas cantan bingo con la misma bola y eso cambia quién se lleva qué premio, un minijuego lo decide en el momento.",
        "**Entrega de premios**: cuando todos los premios tienen dueño, se desvelan del más pequeño al más grande, y el primer premio al final."
      ],
      "tip": "Para calcular, con 30 personas y 6 premios: con bolas especiales, unos 16 / 24 / 29 minutos para 1 / 2 / 3 líneas; en modo Clásico, unos 12 / 15 / 17 minutos. Cuando salga la bola invitada, sube a la jefa o al jefe al escenario para que toque el siguiente número en la pantalla grande: siempre es el momento más ruidoso."
    },

    { "h2": "En el escenario: Juego de timbre" },
    {
      "game": "buzzer",
      "need": "2–50 personas · aprox. 1 min por pregunta · un móvil por persona, pantalla de quien presenta proyectada",
      "p": [
        "Quien presenta hace la pregunta y cada móvil se convierte en un pulsador. Se ordena al momento quién ha pulsado antes, y todo el salón ve quién ha sido más rápido. Perfecto para un **concurso de la empresa**: lo más sonado del año, la frase favorita de la jefa, qué equipo pide más cafés."
      ],
      "steps": [
        "Abre el [Juego de timbre](game:buzzer), proyecta la pantalla y que todos escaneen el código QR.",
        "Lee la pregunta y pulsa «Abrir pulsador». Los botones se encienden tras una cuenta atrás de 3 segundos; pulsar antes no cuenta.",
        "Responde primero quien haya sido más rápido; si falla, pasa al segundo. Puedes escribir las preguntas antes y pulsar «Mostrar pregunta» para que salgan en todos los móviles."
      ],
      "tip": "Con mucha gente, que cada departamento mande 3–5 personas al pulsador y el resto ayude desde su sitio: es mucho más fácil de dirigir que todos a la vez. La última pregunta vale doble."
    },

    { "h2": "Duelo de equipos: Mímica en cadena" },
    {
      "game": "charades-relay",
      "need": "3–10 por equipo, varios equipos si sois muchos · 3–15 min por equipo (5 por defecto) · un móvil para quien presenta",
      "p": [
        "Cada equipo se pone en fila, de espaldas. La primera persona ve la palabra, se gira y se la representa a la siguiente, y así hasta la última, que tiene que adivinarla. Cada uno solo tiene unos segundos antes de que suene el móvil. Al final suele haberse convertido en otra cosa totalmente distinta: el público se lo pasa en grande."
      ],
      "steps": [
        "Abre [Mímica en cadena](game:charades-relay) y ajusta cuántos hay por equipo, los minutos por equipo y los segundos por persona.",
        "Cada departamento sube un equipo al escenario, en fila y de espaldas. Quien presenta enseña la palabra a la primera persona y pulsa «¡A pasar!».",
        "Solo gestos: ni hablar ni hacer ruidos. Gana el equipo que acierte más en su tiempo."
      ],
      "tip": "Después de cada respuesta, recorre la fila hacia atrás preguntando «¿Qué creías que era?»: es el momento más divertido de la noche, y el mejor para pasar el micro."
    },

    { "h2": "En las mesas: Adivina el número" },
    {
      "p": "Entre plato y plato, quien presenta puede anunciar «diez minutos de juegos por mesas» y poner el enlace en la pantalla grande; en cada mesa, una persona lo abre en el móvil."
    },
    {
      "game": "password",
      "need": "3–20 personas · 2–5 min la partida · un móvil que va pasando",
      "p": [
        "El móvil esconde un número y cada uno dice el suyo por turnos. Con cada fallo, el rango se estrecha, y quien acierta el número secreto explota. La regla cabe en una frase: perfecto para una mesa de diez."
      ],
      "tip": "Con 5 segundos para pensar por persona, el ritmo se dispara. Quien explota sirve la bebida a toda la mesa."
    },

    { "h2": "Algunos consejos antes de la cena" },
    {
      "ul": [
        "**Prueba el proyector y la conexión**: conecta el portátil en el sitio el día antes y comprueba el wifi o la cobertura.",
        "**Menos de 30 minutos por juego**: la cena de empresa tiene mucho programa, así que intercala los juegos con discursos y platos.",
        "**¿También hay amigo invisible?** Prueba [El regalo robado](game:gift-steal), explicado en [Cómo se juega a El regalo robado](guide:gift-steal-how-to-play). Más ideas en [Buscar juegos](page:games), filtrando por número de personas."
      ]
    },

    { "h2": "Preguntas frecuentes" },
    {
      "faq": [
        [
          "¿Pueden jugar más de 40 personas a Bingo a lo loco?",
          "Una sala admite hasta 40 personas (sin contar a quien presenta). Si sois más, dad un cartón por mesa y que toda la mesa siga los números, o jugad dos partidas con una sala cada una. Si tienes un evento de más de 40 personas y queréis jugar todos juntos, escríbenos a woohop@vibeweb100.com con el número de personas y el lugar."
        ],
        [
          "¿Hay que descargar una app?",
          "No. Todos son juegos web: quien presenta abre el enlace y listo. En los juegos donde participa todo el mundo, basta con escanear el código QR de la pantalla grande, sin registro."
        ],
        [
          "¿Se puede jugar sin proyector?",
          "Mímica en cadena y Adivina el número solo necesitan un móvil. Bingo a lo loco y el Juego de timbre necesitan una pantalla grande que vea todo el mundo: proyector o tele grande."
        ],
        [
          "¿Sirve también para una fiesta de Año Nuevo?",
          "Sí. Las fiestas de Año Nuevo suelen ser más pequeñas y relajadas, y los 4 juegos encajan igual de bien."
        ]
      ]
    }
  ]
};
