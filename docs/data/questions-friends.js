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

export const WHO_EN = `would get lost in their own neighbourhood|would survive a zombie apocalypse the longest|would fall asleep at a party|would become famous for something silly|would spend the lottery in a month|would be late to their own wedding|would chat with a stranger for an hour|would laugh at a funeral|would adopt ten cats|would forget their best friend's birthday|would win an eating contest|would cry at a cartoon film|would join a gym and never go|would make the best president|would start a really weird business|would move to a cabin with no internet|would eat something off the floor|would end up arguing on TV|knows the most gossip|would believe fake news|would die first in a horror film|would order pizza for breakfast|takes the longest to get ready|would run out of battery at the worst moment|makes friends even in a queue|sings in the shower as if it were a stadium|would get angry playing cards|would run away with a circus|talks to plants|would sign up for a trip to Mars|would break something at someone else's house|would take a secret to the grave|can nap anywhere|would burn the kitchen boiling an egg|would get a tattoo without thinking|would make the best spy|would win a survival reality show|buys useless things online|could live a year without sugar|would end up a teacher|says "I'm almost there" before leaving home|will get rich first|would be the villain of the story|would adopt an exotic animal|laughs at their own joke before telling it|would dance first at a wedding|would sneak into a VIP area|checks three times that the door is locked|would argue with a GPS`.split('|');

export const DILEMMAS_EN = `Which superpower would {X} pick?|Flying|Reading minds|Being invisible
Where would {X} like to live?|By the beach|In the mountains|In a big city
What would {X} ask for as a last dinner?|Pizza|Sushi|Home cooking
Which animal would {X} be?|A sleepy cat|A playful dog|A lonely eagle
If {X} wins a million, they…|Travel the world|Buy a house|Invest it all
In an apocalypse, {X}…|Leads the group|Hides with the food|Joins the zombies
{X}'s perfect weekend is…|A party|Sofa and series|A day trip
What does {X} hate the most?|Getting up early|Waiting|Housework
On a desert island, {X} would take…|A knife|A hammock|A good friend
At a party, {X} is…|On the dance floor|By the food|Gone home early
{X}'s ideal holiday is…|Relaxing|Adventure|Sightseeing
What would {X} save from a fire?|The phone|Photos|The pet
If {X} were famous, it would be as…|A singer|An athlete|An influencer
What would {X} rather give up?|Music|Films|Dessert
When {X} is angry they…|Go quiet|Say everything|Eat something
{X}'s dream job is…|Travel writer|Game tester|Professional napper
Which season is most {X}?|Summer|Winter|Spring
Faced with a spider, {X}…|Screams|Traps it gently|Moves house
{X} would time travel to…|The past|The future|Nowhere
{X}'s phone battery is usually…|Full|About half|Nearly dead`.split('\n').map(l => l.split('|'));
