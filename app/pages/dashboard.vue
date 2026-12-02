<script setup lang="ts">
const {
  profesor,
  cursos,
  asignaturas,
  etiquetaEstado,
  colorEstado,
  actualizandoEstadoId,
  alternarImpartida,
  guardandoNotasId,
  guardarNotas,
  detalleSesion,
  mesesCalendario,
  DIAS_SEMANA_CALENDARIO,
  diasSemanaHorario: dias,
  filasHorario,
  celdas,
  sinNada,
  opcionesHorarioTipo,
  horarioTipoSeleccionadoId,
  asignaturasPendientesDeReparto,
  opcionesCurso,
  cursoSeleccionadoId,
  festivosDelCurso,
  sesionesDelCurso,
  gruposDelCurso,
  estadoReparto,
  resumenDeHoy,
  recargarReparto
} = useDashboardReparto()

const DIAS_SEMANA_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

// "jueves 3/12", con el año si no es el de hoy (las fechas van en UTC para
// no cambiar de día).
function fechaCorta(fechaISO: string) {
  const [anio, mes, dia] = fechaISO.split('-').map(Number)
  const diaSemana = DIAS_SEMANA_LARGOS[new Date(Date.UTC(anio!, mes! - 1, dia!)).getUTCDay()]
  const conAnio = String(anio) !== fechaLocalISO().slice(0, 4) ? `/${anio}` : ''
  return `${diaSemana} ${dia}/${mes}${conAnio}`
}

const { previsualizar, confirmar } = useRedistribucion()

const sidebarAbierto = ref(true)
const vistaReparto = ref<'lista' | 'calendario'>('lista')
const opcionesVistaReparto = [
  { label: 'Lista', value: 'lista' },
  { label: 'Calendario', value: 'calendario' }
]

const diaSeleccionado = ref<string | null>(null)

function alternarDia(fecha: string) {
  diaSeleccionado.value = diaSeleccionado.value === fecha ? null : fecha
}

function onClickCelda(celda: CeldaCalendario | null) {
  if (celda) alternarDia(celda.fecha)
}

// Notas en edición todavía no guardadas, por id de sesión: hasta que no
// se pulsa "Guardar nota" no se toca la base de datos.
const notasEditadas = ref<Record<string, string>>({})

function notaDe(detalle: { id: string, notas: string | null }) {
  return notasEditadas.value[detalle.id] ?? detalle.notas ?? ''
}

async function onGuardarNotas(detalle: { id: string, notas: string | null }) {
  await guardarNotas(detalle.id, notaDe(detalle))
  const { [detalle.id]: _omitida, ...resto } = notasEditadas.value
  notasEditadas.value = resto
}

const sesionesDelDiaSeleccionado = computed(() => {
  if (!diaSeleccionado.value) return []
  return sesionesDelCurso.value
    .filter(s => s.fecha === diaSeleccionado.value)
    .map(s => detalleSesion(s))
})

const diaSeleccionadoEsFestivo = computed(() => {
  if (!diaSeleccionado.value) return false
  return festivosDelCurso.value.some(f => diaSeleccionado.value! >= f.fecha_inicio && diaSeleccionado.value! <= f.fecha_fin)
})

const modalFestivoAbierto = ref(false)
const nuevoFestivoNombre = ref('')
const nuevoFestivoFechaFin = ref('')
const previews = ref<PreviewGrupoAsignatura[] | null>(null)
const previsualizando = ref(false)
const confirmando = ref(false)
const errorRedistribucion = ref('')

function abrirModalFestivo() {
  if (!diaSeleccionado.value) return
  nuevoFestivoNombre.value = ''
  nuevoFestivoFechaFin.value = diaSeleccionado.value
  previews.value = null
  errorRedistribucion.value = ''
  modalFestivoAbierto.value = true
}

async function onPrevisualizar() {
  const cursoId = cursoSeleccionadoId.value
  if (!diaSeleccionado.value || !cursoId) return

  previsualizando.value = true
  errorRedistribucion.value = ''
  try {
    previews.value = await previsualizar(cursoId, {
      fechaInicio: diaSeleccionado.value,
      fechaFin: nuevoFestivoFechaFin.value || diaSeleccionado.value
    })
  } catch (e) {
    errorRedistribucion.value = (e as { message?: string })?.message || 'No se ha podido calcular la redistribución.'
  } finally {
    previsualizando.value = false
  }
}

async function onConfirmarRedistribucion() {
  const cursoId = cursoSeleccionadoId.value
  if (!diaSeleccionado.value || !cursoId || !previews.value) return

  confirmando.value = true
  errorRedistribucion.value = ''
  try {
    await confirmar(
      cursoId,
      { nombre: nuevoFestivoNombre.value, fechaInicio: diaSeleccionado.value, fechaFin: nuevoFestivoFechaFin.value || diaSeleccionado.value },
      previews.value
    )
    modalFestivoAbierto.value = false
    await Promise.all([refreshNuxtData('dashboard-festivos'), recargarReparto()])
  } catch (e) {
    errorRedistribucion.value = (e as { message?: string })?.message || 'No se ha podido confirmar la redistribución.'
  } finally {
    confirmando.value = false
  }
}
</script>

<template>
  <div class="px-4 py-10 sm:px-6 lg:px-8">
    <h1 class="mb-8 text-2xl font-bold">
      Hola{{ profesor?.nombre ? `, ${profesor.nombre}` : '' }}
    </h1>

    <div
      v-if="sinNada"
      class="flex flex-col items-center gap-4 py-16 text-center"
    >
      <p class="text-lg text-muted">
        Todavía no tienes ninguna asignatura, grupo ni horario configurado.
      </p>
      <UButton
        to="/curso/nuevo"
        size="xl"
      >
        Empezar a crear tu curso
      </UButton>
    </div>

    <div
      v-else
      class="flex items-start gap-6"
    >
      <aside
        v-if="sidebarAbierto"
        class="flex w-72 shrink-0 flex-col gap-6"
      >
        <UButton
          icon="i-lucide-panel-left-close"
          color="neutral"
          variant="ghost"
          size="sm"
          class="self-start"
          aria-label="Ocultar menú"
          @click="sidebarAbierto = false"
        >
          Ocultar menú
        </UButton>

        <UCard v-if="cursos?.length">
          <template #header>
            <h2 class="font-semibold">
              Curso
            </h2>
          </template>
          <UFormField
            v-if="opcionesCurso.length > 1"
            label="Viendo"
            class="mb-3"
          >
            <USelect
              v-model="cursoSeleccionadoId"
              :items="opcionesCurso"
              value-key="value"
              class="w-full"
            />
          </UFormField>
          <ul class="flex flex-col gap-2">
            <li
              v-for="curso in cursos"
              :key="curso.id"
            >
              <NuxtLink
                :to="`/curso/${curso.id}`"
                class="text-primary font-medium"
              >
                {{ curso.nombre }}
              </NuxtLink>
              <p class="text-sm text-muted">
                {{ curso.fecha_inicio }} – {{ curso.fecha_fin }}
              </p>
            </li>
          </ul>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">
                Asignaturas
              </h2>
              <UButton
                to="/asignaturas/nueva"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="xs"
                aria-label="Nueva asignatura"
              />
            </div>
          </template>
          <ul
            v-if="asignaturas?.length"
            class="flex flex-col gap-2"
          >
            <li
              v-for="asignatura in asignaturas"
              :key="asignatura.id"
            >
              <NuxtLink
                :to="`/asignaturas/${asignatura.id}`"
                class="text-primary"
              >
                {{ asignatura.nombre }}
              </NuxtLink>
            </li>
          </ul>
          <p
            v-else
            class="text-sm text-muted"
          >
            Aún no tienes asignaturas.
          </p>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">
                Grupos
              </h2>
              <UButton
                to="/grupos/nuevo"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="xs"
                aria-label="Nuevo grupo"
              />
            </div>
          </template>
          <ul
            v-if="gruposDelCurso.length"
            class="flex flex-col gap-2"
          >
            <li
              v-for="grupo in gruposDelCurso"
              :key="grupo.id"
              class="flex items-center gap-2"
            >
              <span
                class="size-2.5 shrink-0 rounded-full"
                :style="{ backgroundColor: grupo.color }"
              />
              <NuxtLink
                :to="`/grupos/${grupo.id}`"
                class="text-primary"
              >
                {{ grupo.nombre }}
              </NuxtLink>
            </li>
          </ul>
          <p
            v-else
            class="text-sm text-muted"
          >
            Aún no tienes grupos.
          </p>
        </UCard>
      </aside>

      <UButton
        v-else
        icon="i-lucide-panel-left-open"
        color="neutral"
        variant="subtle"
        size="sm"
        aria-label="Mostrar menú"
        @click="sidebarAbierto = true"
      />

      <main class="min-w-0 flex-1">
        <UCard
          v-if="resumenDeHoy"
          class="mb-6"
          data-testid="tarjeta-hoy"
        >
          <template #header>
            <h2 class="font-semibold">
              {{ resumenDeHoy.esHoy ? 'Hoy' : resumenDeHoy.fecha ? `Hoy no tienes clase · Próxima: ${fechaCorta(resumenDeHoy.fecha)}` : 'Hoy' }}
            </h2>
          </template>

          <p
            v-if="!resumenDeHoy.fecha"
            class="text-sm text-muted"
          >
            No te quedan clases en este curso.
          </p>

          <ul
            v-else
            class="flex flex-col divide-y divide-default"
          >
            <li
              v-for="clase in resumenDeHoy.clases"
              :key="clase.sesionId"
              class="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-2 font-medium">
                  <span class="text-sm text-muted tabular-nums">{{ clase.horaInicio.slice(0, 5) }}</span>
                  <span
                    class="size-2.5 shrink-0 rounded-full"
                    aria-hidden="true"
                    :style="{ backgroundColor: clase.detalle.color }"
                  />
                  {{ clase.detalle.grupo }} · {{ clase.detalle.asignatura }}
                </p>
                <p class="mt-1 text-sm">
                  {{ clase.detalle.contenido || 'Sin contenido asignado' }}
                </p>
                <p
                  v-if="clase.detalle.notas"
                  class="mt-1 text-sm whitespace-pre-line"
                >
                  <span class="text-muted">Nota para esta clase:</span> {{ clase.detalle.notas }}
                </p>
                <p
                  v-if="clase.notaAnterior"
                  class="mt-1 text-sm whitespace-pre-line"
                >
                  <span class="text-muted">Última nota ({{ fechaCorta(clase.notaAnterior.fecha) }}):</span> {{ clase.notaAnterior.notas }}
                </p>
              </div>

              <div
                v-if="resumenDeHoy.esHoy"
                class="flex items-center gap-2"
              >
                <UBadge
                  :color="colorEstado[clase.detalle.estado] ?? 'neutral'"
                  variant="subtle"
                >
                  {{ etiquetaEstado[clase.detalle.estado] }}
                </UBadge>
                <UButton
                  :icon="clase.detalle.estado === 'impartida' ? 'i-lucide-rotate-ccw' : 'i-lucide-check'"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  :loading="actualizandoEstadoId === clase.sesionId"
                  :aria-label="`${clase.detalle.estado === 'impartida' ? 'Desmarcar' : 'Marcar impartida'}: ${clase.detalle.grupo} ${clase.detalle.asignatura}`"
                  @click="alternarImpartida(clase.sesionId, clase.detalle.estado)"
                >
                  {{ clase.detalle.estado === 'impartida' ? 'Desmarcar' : 'Marcar impartida' }}
                </UButton>
              </div>
            </li>
          </ul>
        </UCard>

        <UCard class="mb-6">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-semibold">
                Horario semanal
              </h2>
              <USelect
                v-if="opcionesHorarioTipo.length > 1"
                v-model="horarioTipoSeleccionadoId"
                :items="opcionesHorarioTipo"
                value-key="value"
                size="sm"
                class="w-48"
              />
            </div>
          </template>

          <div
            v-if="filasHorario.length"
            class="overflow-x-auto"
          >
            <table class="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr>
                  <th class="p-2 text-left text-muted">
                    Hora
                  </th>
                  <th
                    v-for="dia in dias"
                    :key="dia.value"
                    class="p-2 text-left text-muted"
                  >
                    {{ dia.label }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="fila in filasHorario"
                  :key="`${fila.horaInicio}-${fila.horaFin}`"
                  class="border-t border-default"
                >
                  <td class="p-2 align-top whitespace-nowrap text-muted">
                    {{ fila.horaInicio }}–{{ fila.horaFin }}
                  </td>
                  <td
                    v-for="dia in dias"
                    :key="dia.value"
                    class="p-2 align-top"
                  >
                    <div
                      v-if="celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)"
                      class="rounded-md px-2 py-1"
                      :class="celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.propia ? 'text-white' : 'border-2 border-dashed'"
                      :style="celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.propia
                        ? { backgroundColor: celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.color }
                        : { borderColor: celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.color, color: celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.color }"
                    >
                      <p class="font-medium">
                        {{ celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.asignatura }}
                      </p>
                      <p class="text-xs opacity-90">
                        {{ celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.grupo }}
                      </p>
                      <p
                        v-if="!celdas.get(`${fila.horaInicio}-${fila.horaFin}-${dia.value}`)!.propia"
                        class="text-xs italic opacity-90"
                      >
                        La imparte otra persona
                      </p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-else
            class="text-sm text-muted"
          >
            Aún no tienes horarios.
          </p>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-semibold">
                Reparto del curso
              </h2>
              <UTabs
                v-if="sesionesDelCurso.length"
                v-model="vistaReparto"
                :items="opcionesVistaReparto"
                :content="false"
                size="xs"
              />
            </div>
          </template>

          <p
            v-if="estadoReparto === 'cargando'"
            class="mb-4 text-sm text-muted"
          >
            Cargando el reparto…
          </p>
          <UAlert
            v-else-if="estadoReparto === 'error'"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="No se ha podido cargar el reparto"
            description="Recarga la página. Tus sesiones no se han perdido."
            class="mb-4"
          />

          <div
            v-if="asignaturasPendientesDeReparto.length"
            class="mb-4 border-b border-default pb-4"
          >
            <p class="mb-3 text-sm text-muted">
              Asignaturas con horario pero sin reparto generado todavía:
            </p>
            <ul class="flex flex-col gap-1">
              <li
                v-for="item in asignaturasPendientesDeReparto"
                :key="item.id"
              >
                <NuxtLink
                  :to="`/reparto/${item.id}`"
                  class="text-primary text-sm"
                >
                  {{ item.asignaturaNombre }} — {{ item.grupoNombre }} →
                </NuxtLink>
              </li>
            </ul>
          </div>

          <div v-if="sesionesDelCurso.length">
            <div
              v-if="vistaReparto === 'lista'"
              class="max-h-[36rem] overflow-y-auto overflow-x-auto"
            >
              <table class="w-full min-w-[640px] text-sm">
                <thead>
                  <tr class="sticky top-0 bg-default text-left text-muted">
                    <th class="p-2">
                      Fecha
                    </th>
                    <th class="p-2">
                      Grupo
                    </th>
                    <th class="p-2">
                      Asignatura
                    </th>
                    <th class="p-2">
                      Contenido
                    </th>
                    <th class="p-2">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="sesion in sesionesDelCurso"
                    :key="sesion.id"
                    class="border-t border-default"
                  >
                    <td class="p-2 whitespace-nowrap">
                      {{ sesion.fecha }}
                    </td>
                    <td class="p-2 whitespace-nowrap">
                      <span class="inline-flex items-center gap-2">
                        <span
                          class="size-2.5 shrink-0 rounded-full"
                          :style="{ backgroundColor: detalleSesion(sesion).color }"
                        />
                        {{ detalleSesion(sesion).grupo }}
                      </span>
                    </td>
                    <td class="p-2 whitespace-nowrap">
                      {{ detalleSesion(sesion).asignatura }}
                    </td>
                    <td class="p-2">
                      {{ detalleSesion(sesion).contenido }}
                    </td>
                    <td class="p-2">
                      <div class="flex items-center gap-2">
                        <UBadge
                          :color="colorEstado[sesion.estado] ?? 'neutral'"
                          variant="subtle"
                        >
                          {{ etiquetaEstado[sesion.estado] }}
                        </UBadge>
                        <UButton
                          v-if="detalleSesion(sesion).propia && sesion.estado !== 'cancelada'"
                          :icon="sesion.estado === 'impartida' ? 'i-lucide-rotate-ccw' : 'i-lucide-check'"
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          :loading="actualizandoEstadoId === sesion.id"
                          :aria-label="sesion.estado === 'impartida' ? 'Desmarcar como impartida' : 'Marcar como impartida'"
                          @click="alternarImpartida(sesion.id, sesion.estado)"
                        />
                        <span
                          v-else-if="!detalleSesion(sesion).propia"
                          class="text-xs text-muted"
                        >
                          No la impartes tú
                        </span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div
              v-else
              class="flex flex-col gap-6 lg:flex-row lg:items-start"
            >
              <div class="max-h-[46rem] flex-1 overflow-y-auto">
                <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <div
                    v-for="mes in mesesCalendario"
                    :key="mes.etiqueta"
                    class="rounded-lg border border-default p-3"
                  >
                    <p class="mb-2 text-sm font-medium">
                      {{ mes.etiqueta }}
                    </p>
                    <div class="grid grid-cols-5 gap-1 text-center text-xs text-muted">
                      <span
                        v-for="d in DIAS_SEMANA_CALENDARIO"
                        :key="d"
                      >
                        {{ d }}
                      </span>
                    </div>
                    <div
                      v-for="(semana, i) in mes.semanas"
                      :key="i"
                      class="mt-1 grid grid-cols-5 gap-1"
                    >
                      <button
                        v-for="(celda, j) in semana"
                        :key="j"
                        type="button"
                        class="flex min-h-[4.5rem] flex-col items-start gap-0.5 rounded p-1 text-left text-xs"
                        :class="[
                          celda?.festivo
                            ? 'bg-error/10 hover:bg-error/20'
                            : (celda?.sesiones.length ? 'bg-primary/10 hover:bg-primary/20' : ''),
                          diaSeleccionado === celda?.fecha ? 'ring-2 ring-primary' : ''
                        ]"
                        :disabled="!celda"
                        :title="celda?.festivo ?? undefined"
                        @click="onClickCelda(celda)"
                      >
                        <template v-if="celda">
                          <span :class="celda.festivo ? 'font-medium text-error' : 'text-muted'">{{ celda.dia }}</span>
                          <span
                            v-if="celda.festivo"
                            class="block w-full truncate text-[10px] text-error"
                          >
                            {{ celda.festivo }}
                          </span>
                          <span
                            v-for="(s, k) in celda.sesiones.slice(0, 3)"
                            :key="k"
                            class="block w-full truncate rounded px-1 text-[10px] text-white"
                            :style="{ backgroundColor: s.color }"
                          >
                            {{ s.grupo }}
                          </span>
                          <span
                            v-if="celda.sesiones.length > 3"
                            class="text-[10px] text-muted"
                          >
                            +{{ celda.sesiones.length - 3 }} más
                          </span>
                        </template>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="w-full shrink-0 lg:w-80">
                <UCard>
                  <template #header>
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="text-sm font-semibold">
                        {{ diaSeleccionado ?? 'Selecciona un día' }}
                      </h3>
                      <UButton
                        v-if="diaSeleccionado && !diaSeleccionadoEsFestivo"
                        size="xs"
                        color="neutral"
                        variant="subtle"
                        @click="abrirModalFestivo"
                      >
                        Marcar como no lectivo
                      </UButton>
                    </div>
                  </template>

                  <p
                    v-if="!diaSeleccionado"
                    class="text-sm text-muted"
                  >
                    Haz clic en un día del calendario para ver el detalle de sus sesiones.
                  </p>
                  <p
                    v-else-if="!sesionesDelDiaSeleccionado.length"
                    class="text-sm text-muted"
                  >
                    Ese día no tiene sesiones.
                  </p>
                  <div
                    v-else
                    class="flex flex-col gap-4"
                  >
                    <div
                      v-for="(detalle, i) in sesionesDelDiaSeleccionado"
                      :key="i"
                      class="border-b border-default pb-3 last:border-b-0 last:pb-0"
                    >
                      <p class="flex items-center gap-2 font-medium">
                        <span
                          class="size-2.5 shrink-0 rounded-full"
                          :style="{ backgroundColor: detalle.color }"
                        />
                        {{ detalle.grupo }}
                      </p>
                      <p class="text-sm text-muted">
                        {{ detalle.asignatura }}
                      </p>
                      <ul class="mt-1 flex flex-col gap-1 text-sm">
                        <li
                          v-for="(punto, j) in detalle.puntos"
                          :key="j"
                        >
                          <span class="text-muted">{{ punto.tema }} — </span>{{ punto.subtema }}<span v-if="punto.fraccion < 1"> (½)</span>
                        </li>
                      </ul>
                      <p
                        v-if="!detalle.propia"
                        class="mt-2 text-sm text-muted"
                      >
                        Esta sesión la imparte otra persona: no hay nada que marcar ni anotar por tu parte.
                      </p>

                      <div
                        v-else
                        class="mt-2 flex items-center gap-2"
                      >
                        <UBadge
                          :color="colorEstado[detalle.estado] ?? 'neutral'"
                          variant="subtle"
                        >
                          {{ etiquetaEstado[detalle.estado] }}
                        </UBadge>
                        <UButton
                          v-if="detalle.estado !== 'cancelada'"
                          :icon="detalle.estado === 'impartida' ? 'i-lucide-rotate-ccw' : 'i-lucide-check'"
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          :loading="actualizandoEstadoId === detalle.id"
                          @click="alternarImpartida(detalle.id, detalle.estado)"
                        >
                          {{ detalle.estado === 'impartida' ? 'Desmarcar' : 'Marcar impartida' }}
                        </UButton>
                      </div>

                      <UFormField
                        v-if="detalle.propia"
                        label="Anotación"
                        class="mt-2"
                      >
                        <UTextarea
                          :model-value="notaDe(detalle)"
                          placeholder="Ej. faltó medio grupo, repasar ejercicio 4..."
                          size="xs"
                          class="w-full"
                          @update:model-value="(v) => (notasEditadas[detalle.id] = String(v))"
                        />
                        <UButton
                          class="mt-1"
                          size="xs"
                          color="neutral"
                          variant="subtle"
                          :loading="guardandoNotasId === detalle.id"
                          @click="onGuardarNotas(detalle)"
                        >
                          Guardar nota
                        </UButton>
                      </UFormField>
                    </div>
                  </div>
                </UCard>
              </div>
            </div>
          </div>
          <p
            v-else-if="estadoReparto === 'listo' && !asignaturasPendientesDeReparto.length"
            class="text-sm text-muted"
          >
            Todavía no hay ninguna asignatura con horario asignado. Entra en un grupo y añade franjas horarias para poder generar su reparto.
          </p>
        </UCard>
      </main>
    </div>

    <UModal
      v-model:open="modalFestivoAbierto"
      title="Marcar día como no lectivo"
    >
      <template #body>
        <div class="flex flex-col gap-4">
          <p class="text-sm text-muted">
            Se marcará el <strong>{{ diaSeleccionado }}</strong> (y las fechas hasta la de fin) como no lectivo.
            Solo se reorganizan las asignaturas que tuvieran clase alguno de esos días; el resto no se toca.
            Las sesiones ya pasadas se mantienen igual.
          </p>

          <div v-if="sesionesDelDiaSeleccionado.length">
            <p class="mb-2 text-sm font-medium">
              Lo que tocaba dar ese día:
            </p>
            <ul class="flex flex-col gap-1 text-sm">
              <li
                v-for="(detalle, i) in sesionesDelDiaSeleccionado"
                :key="i"
              >
                <span
                  class="size-2 inline-block shrink-0 rounded-full"
                  :style="{ backgroundColor: detalle.color }"
                />
                <span class="text-muted">{{ detalle.grupo }} · {{ detalle.asignatura }} — </span>{{ detalle.contenido }}
              </li>
            </ul>
          </div>

          <UFormField label="Motivo (opcional)">
            <UInput
              v-model="nuevoFestivoNombre"
              placeholder="Ausencia médica"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Hasta">
            <UInput
              v-model="nuevoFestivoFechaFin"
              type="date"
              class="w-full"
            />
          </UFormField>

          <UButton
            :loading="previsualizando"
            @click="onPrevisualizar"
          >
            Previsualizar redistribución
          </UButton>

          <UAlert
            v-if="errorRedistribucion"
            color="error"
            variant="subtle"
            :title="errorRedistribucion"
          />

          <div v-if="previews">
            <p
              v-if="!previews.length"
              class="text-sm text-muted"
            >
              Ninguna asignatura tiene sesiones futuras que reorganizar a partir de esa fecha.
            </p>
            <ResumenRedistribucion
              v-else
              :previews="previews"
            />
          </div>
        </div>
      </template>

      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="confirmando"
          @click="modalFestivoAbierto = false"
        >
          Cancelar
        </UButton>
        <UButton
          v-if="previews"
          :loading="confirmando"
          @click="onConfirmarRedistribucion"
        >
          Confirmar
        </UButton>
      </template>
    </UModal>
  </div>
</template>
