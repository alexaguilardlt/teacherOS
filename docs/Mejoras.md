# Mejoras

## Pendientes

- Recuperar una clase saltada de un día ya pasado (por ejemplo, se marcó por
  error y no se corrigió a tiempo): hoy no se puede, porque lo pasado es
  historia.
- Saltar una clase con la vista previa abierta mientras en otra pestaña se
  marca como impartida: no se cancela pero su contenido se reparte otra vez
  (queda duplicado). Muy improbable.
- **"No me ha dado tiempo"**: pedir una sesión más para un subtema desde el
  dashboard y empujar el resto (con la vista previa de siempre).
- **Ayudar a encajar lo que no cabe** antes del fin de curso: proponer recortar
  media sesión a subtemas o juntar dos subtemas, con vista previa.
- **Corregir el reparto a mano**: en una primera versión, mover un subtema a la
  sesión anterior o siguiente y recolocar el resto.
- Drag and drop al crear o editar el temario (hoy hay flechas de subir/bajar).
- Copias de seguridad de la base de datos mientras se esté en el plan gratuito
  de Supabase (no tiene copias restaurables).

## Hechas

- Cuenta de demostración (`pnpm demo`): un curso escolar completo y al día,
  creado con las mismas funciones que el asistente y "Generar reparto".
- Importar el temario desde Excel (.xlsx), en el asistente y al editar una
  asignatura: una fila por punto (Tema, Punto del tema, Sesiones, Tipo), con
  plantilla descargable y resumen o filas con errores antes de añadirlo. Se
  añade al editor y se guarda como siempre.
- Vista "Hoy" arriba del dashboard: las clases de hoy (o del próximo día con
  clase) en orden de hora, con su contenido, su nota, la última nota de esa
  asignatura-grupo y el botón de marcar como impartida.
- Regenerar un reparto ya hecho no borra lo dado: reorganiza desde hoy lo
  pendiente, con vista previa, conservando lo pasado, lo impartido, las clases
  saltadas y las notas. Con clases dadas o notas, el reparto no se puede
  eliminar (candado); uno recién generado, sí.
- Las notas de las sesiones viajan con su contenido al recolocar; si el
  contenido ya no tiene clase, la vista previa avisa de las notas que se
  perderían.
- El dashboard carga solo las sesiones del curso elegido, por páginas (Supabase
  corta en 1000 filas sin avisar).
- Recuperar una clase saltada (de hoy en adelante): ese día vuelve a tener
  clase y el reparto se recoloca desde su fecha, con vista previa.
- Saltar una clase queda guardado: la sesión pasa a `cancelada` y ninguna
  recolocación ni regeneración vuelve a poner clase ese día.
- Saltar una clase de una sola asignatura, sin marcar el día entero.
- Festivos de un solo día.
- Notas en las sesiones.
- Que el temario no se vaya más allá del fin de curso: lo que no cabe se avisa.
- Editar temario, grupos y curso sin perder el reparto, con vista previa al
  recolocar y candados en lo ya dado.
- Asignaturas compartidas (franjas que imparte otra persona).
- Todo el guardado de varios pasos en una sola transacción.
