# Paredes y planos

Con paredes interiores podés armar una planta entera, no solo un ambiente:
el ambiente es el contorno de la planta y las paredes lo dividen en
habitaciones. Después las amueblás, las iluminás y las pintás como siempre.

## La forma de trabajar

1. En **El ambiente**, poné el **ancho** y la **profundidad** del contorno de
   la planta, y la **altura** de los techos.
2. Pasá a la vista **Planta** (7) y elegí la herramienta **Dibujar** (D).
3. Dibujá las paredes arrastrando sobre el piso, de una punta a la otra.
4. Corregí las medidas a medida que las tengas: escribí cuánto mide cada
   habitación y la pared se corre; las que llegan a ella la siguen.
5. Agregá las puertas y pintá cada lado.

Las medidas no tienen que ser exactas al principio: todo se ajusta después
sin desarmar nada.

## Agregar paredes

**Desde el catálogo:** arriba del **Catálogo**, elegí **Obra**. Hay dos
paredes, **de lado a lado** y **de fondo a frente**. Con un clic, la pared
cruza todo el ambiente por el medio; arrastrándola a la vista 3D, pasa por
donde la soltás.

![Paredes en el catálogo de obra](/screenshots/es/walls-catalog.png)

**Dibujando:** con la herramienta **Dibujar** (D), arrastrá sobre el piso
desde donde empieza la pared hasta donde termina. Va en la dirección en que
más arrastraste. Las puntas se pegan a las paredes del ambiente, a las de
otras paredes y a sus esquinas, o si no, a una cuadrícula de 10 cm (con
**Alt** apretado, sin imán). Mientras dibujás, se ven el largo y el espacio
a cada lado. Una pared que termina en otra llega hasta su cara de atrás, así
la esquina queda llena.

![Paredes dibujadas en la planta](/screenshots/es/walls-plan.png)

Con **Dibujar** elegida, un clic no elige nada: para elegir y mover, volvé a
**Mover** (W).

## Mover y medir

Hacé clic en una pared para elegirla y **arrastrala** por el piso. Mientras
la movés, unas líneas muestran el espacio a cada lado, hasta la pared
paralela más cercana o la del ambiente.

**Las paredes unidas se acompañan.** Si una pared termina en otra, cuando
movés la segunda, la primera se alarga o se acorta para seguir unida. Y si
cambiás el tamaño del ambiente, las paredes que llegan a sus bordes los
siguen.

## Propiedades

![Las propiedades de una pared](/screenshots/es/wall-inspector.png)

- **Tamaño:** largo y espesor (10 cm al empezar, de 5 a 50 cm).
- **Posición:** la **dirección** (de lado a lado o de fondo a frente) y dónde
  está.
- **Espacio a cada lado:** cuánto mide la habitación de cada lado, a la
  altura del medio de la pared. **Escribí la medida** y la pared se corre;
  las paredes unidas a ella la siguen. Así se dimensiona una habitación.
- **Puertas:** **Agregar puerta** pone una de 0,8 × 2 m en el tramo más
  largo. Cada una se ubica por la distancia **desde el inicio** de la pared
  (su punta izquierda o del fondo) hasta el costado de la puerta, con su
  ancho y su altura. Una puerta tan alta como el ambiente es un vano.
- **Ventanas:** **Agregar ventana** pone una de 1,2 × 1 m sobre un antepecho
  de 1 m, por ejemplo de la cocina al patio. Se ubica igual que una puerta,
  con su antepecho, su altura y su vidrio (transparente, polarizado,
  esmerilado o ninguno). En el cálculo la luz pasa entera: el vidrio es solo
  de la imagen.
- **Terminación:** cada cara de la pared puede tener su propio color o
  material; si no, es como las paredes del ambiente.

**⌘D** duplica la pared un metro más allá, y **Supr** la borra.

## Puertas en las paredes del ambiente

Las cuatro paredes del ambiente son las de afuera de la planta. En **Obra**,
además de las ventanas, hay **Puerta**, **Puerta vidriada** y **Portón de
garage**: aberturas que llegan al piso. Cualquier ventana que bajes hasta el
piso pasa a ser una puerta. En **Vidrio**, **Hoja ciega** es una puerta
cerrada (para la luz, es pared) y **Ninguno (abierta)** la deja abierta: entra
la luz del día y sale la del ambiente.

## Zonas y patios

Una **zona** es una parte de la planta con nombre: la cocina, el living, el
patio. En **Obra**, arrastrá **Zona** o **Patio** sobre el piso: ocupa el
espacio entre las paredes que rodean ese punto. En sus propiedades:

- **Nombre**, **Tamaño** y **Posición**. Si movés paredes, **Ajustar entre
  las paredes** la vuelve a ajustar alrededor de su centro.
- **Cielorraso:** **Bajo techo**, o **Abierta al cielo**, como un patio: no
  tiene techo, entra el cielo y el sol, y se va la luz de las lámparas.
- **Terminación:** su **Piso** (por ejemplo, cerámica en la cocina) y las
  **Paredes del borde**, las del ambiente que la limitan (por ejemplo,
  ladrillo en el patio).

Las zonas se eligen en **Escena**: un clic en el piso sigue quitando la
selección.

## Escaleras

**Escalera recta**, en **Obra**, agrega una escalera maciza que sube hasta el
techo. En sus propiedades elegís hacia dónde sube, el ancho, el largo y la
altura; los escalones se calculan solos, de unos 17 cm, y se ve cuántos son y
su medida. Se mueve arrastrándola sobre el piso, y hace sombra en la imagen y
en el cálculo.

## Pintar las paredes

En **El ambiente**, la sección **Paredes** tiene **Todas** y cada una de las
cuatro paredes del ambiente. Con **Todas** cambiás las que no tienen color
propio; con una, solo esa, por ejemplo una pared de acento. Las paredes con
color propio tienen un punto, y **Como las demás paredes** las devuelve al
resto.

Las caras de las paredes interiores se pintan en su **Terminación**, del
mismo modo.

## La luz

En la imagen, las esquinas, los escalones y donde los muebles tocan el piso
se oscurecen un poco, como en la realidad (oclusión ambiental), y lo que
mira hacia arriba recibe más luz rebotada que lo que mira hacia abajo: por
eso se distinguen los escalones.

Las paredes cortan la luz: lo que está del otro lado queda en sombra, y la
luz que rebota no cruza de una habitación a otra. Por una puerta sí pasa.
El color de cada pared cambia cuánta luz devuelve, en el cálculo y en la
imagen.

En la imagen, solo las ocho luces más fuertes hacen sombra: en una planta
con muchas, algunas pueden verse a través de las paredes. El **Análisis**
no tiene ese límite.

Con paredes, el cálculo tarda más: unos segundos en una planta de 80 m². En
una casa entera, la luz que rebota puede tardar minutos; con **Luz que
rebota** apagada en **Análisis**, el cálculo es casi inmediato.
