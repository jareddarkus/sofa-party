// "Who of us…?" prompts and "what would X choose?" dilemmas. All written for this game.
export const WHO = `se perdería en su propio barrio|sobreviviría más tiempo a un apocalipsis zombi|se quedaría dormido en una fiesta|acabaría siendo famoso por una tontería|se gastaría la lotería en un mes|llegaría tarde a su propia boda|hablaría con un desconocido durante una hora|se reiría en un funeral|adoptaría diez gatos|olvidaría el cumpleaños de su mejor amigo|ganaría un concurso de comer|lloraría con una película de dibujos|se apuntaría al gimnasio y no iría nunca|sería el mejor presidente|montaría un negocio rarísimo|se iría a vivir a una cabaña sin internet|se comería algo del suelo|acabaría en la tele discutiendo|sabe más cotilleos|se creería una noticia falsa|sería el primero en morir en una película de terror|pediría pizza para desayunar|tardaría más en arreglarse|se quedaría sin batería en el peor momento|haría amigos hasta en la cola del pan|cantaría en la ducha como si fuera un estadio|se enfadaría jugando a las cartas|se escaparía con un circo|hablaría con las plantas|se apuntaría a un viaje a Marte|rompería algo en casa ajena|guardaría un secreto hasta la tumba|se echaría la siesta en cualquier sitio|quemaría la cocina haciendo un huevo|se haría un tatuaje sin pensarlo|sería mejor espía|ganaría un reality de supervivencia|se perdería una oferta por no mirar el móvil|se compraría algo inútil por internet|sería capaz de vivir un año sin azúcar|acabaría de profesor|diría «ya estoy llegando» sin haber salido|se haría millonario antes|sería el villano de la historia|adoptaría un animal exótico|se reiría de su propio chiste antes de contarlo|bailaría primero en una boda|se colaría en una zona VIP|revisaría tres veces si cerró la puerta|sería capaz de discutir con un GPS`.split('|');

// [question, option A, option B, option C]
export const DILEMMAS = `¿Qué superpoder elegiría {X}?|Volar|Leer la mente|Ser invisible
¿Dónde querría vivir {X}?|En la playa|En la montaña|En una gran ciudad
¿Qué pediría {X} como última cena?|Pizza|Sushi|La comida de casa
¿Qué animal sería {X}?|Un gato dormilón|Un perro juguetón|Un águila solitaria
Si le toca un millón, {X}…|Viaja por el mundo|Compra una casa|Lo invierte todo
En un apocalipsis, {X}…|Lidera el grupo|Se esconde con comida|Se une a los zombis
El fin de semana perfecto de {X} es…|Fiesta|Sofá y series|Excursión
¿Qué odia más {X}?|Madrugar|Esperar colas|Limpiar
¿Qué se llevaría {X} a una isla desierta?|Un cuchillo|Un libro|Un altavoz
Ante una araña, {X}…|La saca con cariño|Grita y huye|La ignora
¿Qué época visitaría {X}?|El antiguo Egipto|Los años 80|El año 3000
¿Qué talento querría {X}?|Cantar genial|Cocinar como un chef|Hablar todos los idiomas
Cuando está nervioso, {X}…|Come|Habla sin parar|Se queda mudo
¿Qué trabajo haría {X} gratis?|Probar videojuegos|Cuidar animales|Catar comida
El peor castigo para {X} sería…|Una semana sin móvil|Una semana sin dulces|Una semana sin hablar
¿Cómo duerme {X}?|Como un tronco|Con mil vueltas|Abrazado a algo
En un karaoke, {X}…|Coge el micro primero|Solo canta en grupo|Huye al baño
¿Qué elige {X} de postre?|Helado|Tarta de queso|Fruta
Si {X} fuera un famoso, sería…|Actor|Cantante|Deportista
¿Qué haría {X} si encuentra 50 euros?|Buscar al dueño|Invitar a todos|Guardarlos sin decir nada
¿Con qué se asusta más {X}?|Alturas|Oscuridad|Mar abierto
En vacaciones, {X} es de…|Planear cada hora|Improvisar|Dejar que decidan otros`.split('\n').map(l => l.split('|'));
