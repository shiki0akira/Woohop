// «Cómo llevar un bingo en la cena de empresa» – versión en español (2026-12-20, reescrita desde zh-TW, no traducida frase a frase). Estructura: src/guides.mjs.
// Nombre del juego y botones como en la página en español (Bingo a lo loco, bola invitada, Clásico, Copiar enlace). Tiempos: timeHint en apps/yearend/app/app.js.
export default {
  "min": 7,
  "og": ["Bingo en la cena de empresa", "Premios, horario y guion"],
  "title": "Cómo llevar un bingo en la cena de empresa: premios, horario y guion",
  "desc": "Cuántos premios poner, a cuántas líneas jugar, cuándo empezar y qué decir al micrófono para convertir el sorteo en un bingo.",
  "h1": "Cómo llevar un bingo en la cena de empresa: premios, horario y guion para presentar",
  "seoTitle": "Bingo en la cena de empresa: premios, horario y guion | Woohop",
  "seoDesc": "¿Te toca presentar el bingo de la cena de empresa? Cuántos premios poner, cuánto dura a 1, 2 o 3 líneas, en qué momento jugar, qué decir al micrófono y qué probar antes. Y qué hacer con quien llega tarde, con un móvil sin batería o si sois más de 40.",
  "lead": [
    "En muchas cenas de empresa, el sorteo es el momento en que decae el ambiente: se lee un nombre, luego otro, y el resto aplaude. Con un bingo, todo el mundo está pendiente de su cartón desde la primera bola y, mientras queden premios, cualquiera puede ganar.",
    "Esta guía es para quien va a tener el micrófono. Con [Bingo a lo loco](game:yearend-bingo), de Woohop, como ejemplo, verás cómo organizar los premios, cuándo jugar, qué decir en cada momento y qué hacer si surge algún problema."
  ],
  "blocks": [
    { "cta": "yearend-bingo" },

    { "h2": "El juego en 30 segundos" },
    { "p": "Abres una sala en un portátil conectado al proyector. Todos escanean el código QR y cada móvil se convierte en un cartón de 5×5. Cuando sale un número en la pantalla grande, cada persona lo toca en su cartón para marcarlo. Al completar las líneas necesarias, ¡bingo! **Cuanto antes cantes bingo, mejor premio.**" },
    { "p": "Cada 5 bolas hay un minijuego, y quien gana marca la casilla que quiera. También caen bolas especiales por sorpresa: una regala una casilla a todo el mundo y otra hace explotar una a quien estaba a punto de ganar. No hace falta que te aprendas nada, la pantalla grande va explicando las reglas." },
    { "figs": [["p01-card", "Un cartón de bingo en el móvil: el número que acaba de salir se ilumina, con un aviso para tocarlo"], ["p02-mini", "Un minijuego en el móvil: contar 10 segundos mentalmente y parar"]], "caption": "Izquierda: ha salido tu número, tócalo. Derecha: uno de los minijuegos que aparecen cada 5 bolas." },

    { "h2": "Antes de la cena: cómo organizar los premios" },
    { "p": "Al abrir la sala, escribe los premios de mayor a menor, **con el primer premio arriba del todo**. Cada nivel puede tener varios premios, con un máximo de 8 niveles. El primer bingo se lleva el primer premio, los siguientes van bajando por la lista y nadie gana dos veces." },
    {
      "ul": [
        "**El número de premios marca la duración**: la partida acaba cuando se han repartido todos. Para la primera vez, entre 6 y 10 es lo ideal.",
        "**Un premio grande y varios pequeños**: por ejemplo, 1 primer premio, 2 segundos y 3 terceros. Si hay bastantes premios pequeños, la gente sigue jugando aunque el grande ya tenga dueño.",
        "**Los detalles para todos, aparte**: si los metes en la lista, la partida no acabará hasta que casi todo el salón haya cantado bingo.",
        "**Pon el nombre del regalo**: se ve en la pantalla grande y atrae mucho más que «Tercer premio». Tienes 16 caracteres."
      ]
    },
    { "figs": [["02-prizes", "La pantalla grande muestra los premios de hoy: un primer premio, dos segundos y tres terceros"]], "caption": "La partida empieza enseñando los premios: es tu momento para presentarlos." },

    { "h2": "¿Una, dos o tres líneas? Depende del tiempo que tengas" },
    { "p": "Al abrir la sala decides dos cosas más: cuántas líneas hacen falta para cantar bingo y si jugáis con bolas especiales y minijuegos. Con 30 personas y 6 premios, calcula más o menos esto:" },
    {
      "ul": [
        "**1 línea**: unos 16 minutos con bolas especiales y 12 en modo Clásico. Si vais justos de tiempo o queréis jugar dos partidas.",
        "**2 líneas**: unos 24 minutos con bolas especiales y 15 en modo Clásico. **Elige esta opción la primera vez.**",
        "**3 líneas**: unos 29 minutos con bolas especiales y 17 en modo Clásico. Si el bingo es el plato fuerte de la noche."
      ]
    },
    { "p": "«Con bolas especiales» incluye también los minijuegos y anima mucho más, así que elígelo si tenéis tiempo. «Clásico» es solo con números, ideal para un grupo más tranquilo o un programa apretado. Si cambias los premios, la pantalla de ajustes vuelve a calcular la duración: apunta ese tiempo en el programa y listo." },

    { "h2": "El mejor momento para jugar" },
    {
      "ul": [
        "**Abre la sala mientras llega la gente**: con el código QR en la pantalla grande, cada uno lo escanea al sentarse. La sala solo se cierra tras 3 horas sin actividad.",
        "**Después del plato principal y antes del postre**: ya habéis cenado y todavía no se ha ido nadie.",
        "**Evita el momento de servir**: con los platos pasando de mano en mano, nadie juega a los minijuegos.",
        "**Los discursos, antes**, y avisa a la dirección: cuando salga la bola invitada, necesitarás a alguien en el escenario."
      ]
    },
    { "figs": [["01-lobby", "La sala de espera en la pantalla grande: a la izquierda, el código de la sala y el código QR; a la derecha, las 15 personas que ya están dentro"]], "caption": "Enseña esta pantalla mientras llega la gente y verás de un vistazo quién está dentro." },

    { "h2": "Qué comprobar 10 minutos antes" },
    {
      "ul": [
        "**La imagen**: conecta el proyector o la tele y ve hasta la última mesa. Si desde allí se leen los números, perfecto.",
        "**El sonido**: conecta el portátil a los altavoces del local. La música se activa y se quita arriba a la derecha.",
        "**Internet**: el portátil y los móviles necesitan conexión, pero no tiene que ser el mismo wifi. Si la señal del local es mala, prueba antes el portátil compartiendo los datos de tu móvil.",
        "**El máximo de personas**: viene puesto en 30 y puedes subirlo a 40 al abrir la sala.",
        "**Alguien que ayude entre las mesas**: así echa una mano a quien no consiga escanear el código y tú te centras en presentar."
      ]
    },

    { "h2": "Qué decir: un guion listo para leer" },
    { "h3": "Para empezar" },
    { "p": "«**¡Este año no sacamos papelitos, este año jugamos al bingo! Coged el móvil y escanead el código QR de la pantalla grande. Cada uno tendrá su cartón y, cuanto antes cantéis bingo, mejor premio.**»" },
    { "h3": "Antes de la primera bola" },
    { "p": "«**Cuando salga vuestro número, tenéis que tocarlo vosotros. ¡Si se os olvida, no cuenta! Con dos líneas, pulsad Bingo. Y cada cinco bolas hay un minijuego: quien gana elige una casilla.**» Cambia el número de líneas según lo que hayas puesto." },
    { "h3": "Cuando a alguien le falta una casilla" },
    { "p": "Cuando a alguien le falta una sola casilla, su nombre ocupa toda la pantalla grande durante unos segundos. «**¡A Diego y a Carla les falta solo una! Los de al lado, mirad su cartón: ¿qué número necesitan?**» Decir nombres es la forma más fácil de animar la sala, y nunca falla." },
    { "figs": [["03-board", "«¡Falta una!» ocupa toda la pantalla grande con los nombres y avatares de Diego y Carla"]], "caption": "En cuanto aparezcan los nombres, léelos en voz alta." },
    { "h3": "Cuando sale la bola invitada" },
    { "p": "«**¡La bola invitada! Este número no lo elige la máquina, lo elige nuestra jefa. ¡Un aplauso, que suba! Y vosotros, ¡gritad el número que necesitáis!**» Deja que la gente grite unos segundos antes de tocar la pantalla: suele ser el momento más ruidoso de la noche." },
    { "figs": [["05-boss", "La bola invitada en la pantalla grande, con todos los números que quedan para elegir"]], "caption": "El juego espera a que la persona que ha subido toque un número en el portátil. ¿No quieres hacer subir a nadie? El botón de abajo a la derecha saca uno al azar." },
    { "h3": "Con el primer bingo" },
    { "p": "«**¡Primer bingo de la noche! ¿Y qué se lleva? Todavía no os lo digo. Los demás, a seguir, ¡que quedan premios!**»" },
    { "figs": [["06-bingo", "«¡Bingo!» ocupa toda la pantalla grande con el nombre de quien lo ha cantado"]], "caption": "La pantalla grande celebra cada bingo. Qué premio toca es secreto hasta el final." },
    { "h3": "Para la entrega de premios" },
    { "p": "Cuando todos los premios tienen dueño, se cierra el telón y empieza la entrega. Los premios se desvelan solos, uno a uno, del más pequeño al primer premio: no hay que pulsar nada. Cuando salga el primer premio, haz subir a la vez a todos los que han ganado para darles su premio y hacer la foto. «**Y por último, el primer premio de este año es para…**» Guárdate la frase para cuando solo quede el primer premio." },
    { "figs": [["07-result", "El podio: el primer premio en el centro, los segundos a los lados y los terceros en la fila de abajo"]], "caption": "La partida acaba en el podio, un buen fondo para la foto de grupo." },

    { "h2": "Trucos para que todo fluya" },
    {
      "ul": [
        "**El juego avanza solo**: después de empezar, las reglas, los premios, los cartones y las bolas van saliendo uno tras otro, con 5 segundos entre bola y bola. Cuando alguien canta bingo, se anuncia unos segundos y la partida sigue. Si necesitas más tiempo, pulsa «Pausar», abajo a la derecha; para ir más rápido, pulsa la barra espaciadora o el botón de al lado.",
        "**No hace falta explicar los minijuegos**: antes de cada uno, una animación en la pantalla grande enseña cómo se juega. Tú solo tienes que animar.",
        "**Sin discusiones por un empate**: si varias personas cantan bingo con la misma bola y eso cambia quién se lleva qué, un minijuego lo decide en el momento."
      ]
    },

    { "h2": "Preguntas frecuentes" },
    {
      "faq": [
        ["¿Y si somos más de 40?", "Una sala admite hasta 40 personas, sin contar a quien presenta. Si sois más, dad un cartón por mesa: toda la mesa sigue los números y comparte el premio. Si queréis jugar más de 40 personas en la misma partida, escríbenos a woohop@vibeweb100.com con el número de personas y el lugar."],
        ["¿Puede entrar quien llega tarde?", "Sí, pero el código QR deja de mostrarse cuando empieza la partida. Antes de empezar, pulsa «Copiar enlace» en la sala de espera y mándalo al chat de la empresa. Quien lo abra recibirá un cartón y aún podrá marcar los números que ya hayan salido."],
        ["¿Y si alguien se queda sin batería o cierra la página?", "Con el mismo móvil y el mismo navegador, basta con volver a abrirla: el cartón y las casillas marcadas siguen ahí. Con otro móvil hay que entrar de nuevo y se recibe un cartón nuevo."],
        ["¿Se puede jugar sin proyector?", "Hace falta una pantalla que vea todo el mundo, pero también sirve una tele grande. Si sois pocos, basta con el portátil en el centro de la mesa."],
        ["¿Sirve también con cartones de papel?", "Sí, los consejos sobre premios, horario y guion valen igual. Solo tendréis que imprimir los cartones, comprobar los números a mano en cada bingo y preparar vuestros propios minijuegos."],
        ["¿Es gratis? ¿Hace falta una app?", "Bingo a lo loco es un juego web gratuito. No hay que descargar nada, y no tenéis que registraros ni tú ni quienes juegan."]
      ]
    },
    { "guide": "yearend-party-games" }
  ]
};
