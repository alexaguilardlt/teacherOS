<script setup lang="ts">
import type { ElementoTemarioWizard, TemaWizard, TipoElementoSuelto } from '~/stores/cursoWizard.types'
import { moverEnLista } from '~/utils/listas'
import type { PreviewGrupoAsignatura } from '~/composables/useRedistribucion'
import { fechaLocalISO } from '~/utils/fechas'
import { subtemasYaDados, temarioAfectaAlReparto } from '~/utils/repartoAlgoritmo'
import { planificarGuardadoTemario, type PlanGuardadoTemario } from '~/utils/temario'

const route = useRoute()
const asignaturaId = route.params.id as string

const supabase = useSupabaseClient()
const { previsualizarCambioTemario } = useRedistribucion()

const etiquetaTipoSuelto: Record<TipoElementoSuelto, string> = {
  repaso: 'Repaso',
  examen: 'Examen',
  exposicion_oral: 'Exposición oral',
  otro: 'Otro'
}

const opcionesTipoSuelto: { tipo: TipoElementoSuelto, etiqueta: string }[] = [
  { tipo: 'repaso', etiqueta: 'Añadir repaso' },
  { tipo: 'examen', etiqueta: 'Añadir examen' },
  { tipo: 'exposicion_oral', etiqueta: 'Añadir exposición oral' },
  { tipo: 'otro', etiqueta: 'Añadir otro' }
]

const { data: asignatura } = await useAsyncData(`asignatura-${asignaturaId}`, async () => {
  const { data } = await supabase
    .from('asignaturas')
    .select('id, nombre')
    .eq('id', asignaturaId)
    .single()
  return data
})

if (!asignatura.value) {
  throw createError({ statusCode: 404, statusMessage: 'Asignatura no encontrada' })
}

const { data: temasIniciales } = await useAsyncData(`asignatura-${asignaturaId}-temas`, async () => {
  const { data } = await supabase
    .from('temas')
    .select('id, nombre, orden')
    .eq('asignatura_id', asignaturaId)
    .order('orden', { ascending: true })
  return data ?? []
})

const { data: subtemasIniciales } = await useAsyncData(`asignatura-${asignaturaId}-subtemas`, async () => {
  const { data } = await supabase
    .from('subtemas')
    .select('id, tema_id, nombre, tipo, duracion_sesiones, orden')
    .eq('asignatura_id', asignaturaId)
    .order('orden', { ascending: true })
  return data ?? []
})

// Sesiones en las que aparece algún subtema de la asignatura: sirven para
// saber qué se ha dado ya (y no se puede borrar).
const { data: sesionesConSubtemas } = await useAsyncData(`asignatura-${asignaturaId}-sesiones`, async () => {
  const subtemaIds = (subtemasIniciales.value ?? []).map(s => s.id)
  if (!subtemaIds.length) return { sesiones: [], enlaces: [] }
  const { data: enlaces } = await supabase
    .from('sesion_subtemas')
    .select('sesion_id, subtema_id')
    .in('subtema_id', subtemaIds)
  const sesionIds = [...new Set((enlaces ?? []).map(e => e.sesion_id))]
  if (!sesionIds.length) return { sesiones: [], enlaces: [] }
  const { data: sesiones } = await supabase
    .from('sesiones')
    .select('id, franja_horaria_id, fecha, estado')
    .in('id', sesionIds)
  return {
    sesiones: (sesiones ?? []).map(s => ({ id: s.id, franjaId: s.franja_horaria_id, fecha: s.fecha, estado: s.estado })),
    enlaces: (enlaces ?? []).map(e => ({ sesionId: e.sesion_id, subtemaId: e.subtema_id }))
  }
})

const fechaDadoPorSubtemaId = computed(() =>
  subtemasYaDados(sesionesConSubtemas.value?.sesiones ?? [], sesionesConSubtemas.value?.enlaces ?? [], fechaLocalISO())
)

// Texto para el botón de borrar desactivado, o undefined si se puede borrar.
function motivoNoBorrable(subtemaIds: string[]) {
  const fechas = subtemaIds.map(id => fechaDadoPorSubtemaId.value.get(id)).filter(f => f !== undefined).sort()
  if (!fechas.length) return undefined
  return `Ya se dio el ${fechas[0]!.split('-').reverse().join('/')}: no se puede borrar.`
}

const nombre = ref(asignatura.value.nombre)

// Reconstruye la secuencia única de la asignatura combinando temas.orden y
// subtemas.orden (comparten el mismo contador, ver guardar()): cada tema
// consume su propia posición antes de que empiecen sus subtemas de
// contenido, así que mezclando ambas listas por "orden" se recupera el
// orden exacto en el que se añadieron temas y elementos sueltos.
//
// Lo que ya existe usa su id de la base de datos como clienteId: al guardar
// se actualiza en vez de borrarse y recrearse, y las sesiones ya repartidas
// siguen apuntando a sus subtemas.
const contenidoPorTema = new Map<string, NonNullable<typeof subtemasIniciales.value>>()
for (const subtema of (subtemasIniciales.value ?? []).filter(s => s.tipo === 'contenido')) {
  const lista = contenidoPorTema.get(subtema.tema_id!) ?? []
  lista.push(subtema)
  contenidoPorTema.set(subtema.tema_id!, lista)
}

const elementosOrdenables = [
  ...(temasIniciales.value ?? []).map(tema => ({
    orden: tema.orden,
    elemento: {
      clienteId: tema.id,
      clase: 'tema' as const,
      nombre: tema.nombre,
      subtemas: (contenidoPorTema.get(tema.id) ?? [])
        .slice()
        .sort((a, b) => a.orden - b.orden)
        .map(s => ({ clienteId: s.id, nombre: s.nombre, duracionSesiones: Number(s.duracion_sesiones) })),
      duracionSesiones: 1
    } satisfies ElementoTemarioWizard
  })),
  ...(subtemasIniciales.value ?? []).filter(s => s.tipo !== 'contenido').map(s => ({
    orden: s.orden,
    elemento: {
      clienteId: s.id,
      clase: 'suelto' as const,
      tipo: s.tipo as TipoElementoSuelto,
      nombre: s.nombre,
      duracionSesiones: Number(s.duracion_sesiones)
    } satisfies ElementoTemarioWizard
  }))
].sort((a, b) => a.orden - b.orden)

const elementos = ref<ElementoTemarioWizard[]>(elementosOrdenables.map(e => e.elemento))

// Lo importado se añade al final y no se guarda hasta pulsar "Guardar
// cambios" (con su vista previa si ya hay reparto).
const avisoImportacion = ref('')
function importarElementos(nuevos: ElementoTemarioWizard[]) {
  elementos.value.push(...nuevos)
  avisoImportacion.value = `Añadidos ${nuevos.length} ${nuevos.length === 1 ? 'elemento' : 'elementos'} al final del temario. Revísalos y pulsa "Guardar cambios".`
}

function agregarTema() {
  avisoImportacion.value = ''
  elementos.value.push({ clienteId: crypto.randomUUID(), clase: 'tema', nombre: '', subtemas: [], duracionSesiones: 1 })
}

function agregarElementoSuelto(tipo: TipoElementoSuelto) {
  avisoImportacion.value = ''
  elementos.value.push({ clienteId: crypto.randomUUID(), clase: 'suelto', tipo, nombre: '', duracionSesiones: 1 })
}

function eliminarElemento(elementoClienteId: string) {
  avisoImportacion.value = ''
  elementos.value = elementos.value.filter(elemento => elemento.clienteId !== elementoClienteId)
}

function moverElemento(elementoClienteId: string, direccion: 'arriba' | 'abajo') {
  moverEnLista(elementos.value, elementoClienteId, direccion)
}

function agregarSubtema(temaClienteId: string) {
  avisoImportacion.value = ''
  const tema = elementos.value.find((e): e is TemaWizard => e.clienteId === temaClienteId && e.clase === 'tema')
  tema?.subtemas.push({ clienteId: crypto.randomUUID(), nombre: '', duracionSesiones: 1 })
}

function eliminarSubtema(temaClienteId: string, subtemaClienteId: string) {
  avisoImportacion.value = ''
  const tema = elementos.value.find((e): e is TemaWizard => e.clienteId === temaClienteId && e.clase === 'tema')
  if (!tema) return
  tema.subtemas = tema.subtemas.filter(subtema => subtema.clienteId !== subtemaClienteId)
}

function moverSubtema(temaClienteId: string, subtemaClienteId: string, direccion: 'arriba' | 'abajo') {
  const tema = elementos.value.find((e): e is TemaWizard => e.clienteId === temaClienteId && e.clase === 'tema')
  if (!tema) return
  moverEnLista(tema.subtemas, subtemaClienteId, direccion)
}

const guardando = ref(false)
const errorMessage = ref('')

// Si el cambio afecta a un reparto ya generado, antes de guardar se enseña
// cómo quedarían las sesiones a partir de hoy, y el temario y el reparto
// se guardan juntos: nunca queda un temario nuevo con sesiones del viejo.
const planPendiente = ref<PlanGuardadoTemario | null>(null)
const previewsRecolocacion = ref<PreviewGrupoAsignatura[]>([])
const modalRecolocarAbierto = ref(false)

async function guardar() {
  avisoImportacion.value = ''
  guardando.value = true
  errorMessage.value = ''

  try {
    const plan = planificarGuardadoTemario(asignaturaId, elementos.value, {
      temaIds: (temasIniciales.value ?? []).map(t => t.id),
      subtemaIds: (subtemasIniciales.value ?? []).map(s => s.id)
    })

    const borradoYaDado = plan.subtemaIdsABorrar.find(id => fechaDadoPorSubtemaId.value.has(id))
    if (borradoYaDado) {
      throw new Error('No se puede borrar un punto del temario que ya se ha dado.')
    }

    const antes = (subtemasIniciales.value ?? []).map(s => ({ id: s.id, duracionSesiones: Number(s.duracion_sesiones) }))
    const despues = plan.subtemas.map(s => ({ id: s.id, duracionSesiones: s.duracion_sesiones }))
    if (temarioAfectaAlReparto(antes, despues)) {
      const previews = await previsualizarCambioTemario(
        asignaturaId,
        plan.subtemas.map(s => ({ id: s.id, nombre: s.nombre, duracionSesiones: s.duracion_sesiones }))
      )
      if (previews.length) {
        planPendiente.value = plan
        previewsRecolocacion.value = previews
        errorRecolocacion.value = ''
        modalRecolocarAbierto.value = true
        return
      }
    }

    await guardarTemario(plan, [])
  } catch (e) {
    errorMessage.value = (e as { message?: string })?.message || 'No se han podido guardar los cambios. Inténtalo de nuevo.'
  } finally {
    guardando.value = false
  }
}

const recolocando = ref(false)
const errorRecolocacion = ref('')

async function confirmarRecolocacion() {
  if (!planPendiente.value) return
  recolocando.value = true
  errorRecolocacion.value = ''
  try {
    await guardarTemario(planPendiente.value, previewsRecolocacion.value)
  } catch (e) {
    // Si falla no se ha guardado nada: la vista previa sigue valiendo y se
    // puede reintentar desde aquí mismo.
    errorRecolocacion.value = (e as { message?: string })?.message || 'No se han podido guardar los cambios. Inténtalo de nuevo.'
  } finally {
    recolocando.value = false
  }
}

// Todo en una transacción (función de Postgres guardar_temario, migración
// 015): o se guardan el temario y su reparto recolocado, o nada.
async function guardarTemario(plan: PlanGuardadoTemario, previews: PreviewGrupoAsignatura[]) {
  const { error } = await supabase.rpc('guardar_temario', {
    p_asignatura_id: asignaturaId,
    p_nombre: nombre.value,
    p_temas: plan.temas.map(t => ({ id: t.id, nombre: t.nombre, orden: t.orden })),
    p_subtemas: plan.subtemas.map(s => ({
      id: s.id,
      tema_id: s.tema_id,
      nombre: s.nombre,
      tipo: s.tipo,
      duracion_sesiones: s.duracion_sesiones,
      orden: s.orden
    })),
    p_tema_ids_a_borrar: plan.temaIdsABorrar,
    p_subtema_ids_a_borrar: plan.subtemaIdsABorrar,
    p_recolocaciones: recolocacionesConfirmadas(previews)
  })
  if (error) throw error

  await navigateTo('/dashboard')
}

const eliminando = ref(false)

async function eliminarAsignatura() {
  if (!confirm('¿Eliminar esta asignatura? Se borrarán también sus temas y su asignación a grupos.')) return

  eliminando.value = true
  const { error } = await supabase.from('asignaturas').delete().eq('id', asignaturaId)
  eliminando.value = false

  if (error) {
    errorMessage.value = 'No se ha podido eliminar la asignatura.'
    return
  }

  await navigateTo('/dashboard')
}
</script>

<template>
  <UContainer class="py-10">
    <h1 class="mb-6 text-lg font-semibold">
      Editar asignatura
    </h1>

    <UCard class="mb-6">
      <UFormField label="Nombre de la asignatura">
        <UInput
          v-model="nombre"
          class="w-full"
        />
      </UFormField>
    </UCard>

    <p
      v-if="!elementos.length"
      class="mb-4 text-sm text-muted"
    >
      Todavía no has añadido ningún tema.
    </p>

    <div
      v-for="(elemento, indiceElemento) in elementos"
      :key="elemento.clienteId"
      class="mb-4 rounded-lg border border-default p-4"
    >
      <template v-if="elemento.clase === 'tema'">
        <div class="mb-3 flex items-end gap-3">
          <UFormField
            label="Tema"
            class="flex-1"
          >
            <UInput
              v-model="elemento.nombre"
              placeholder="Nombre del tema"
              class="w-full"
            />
          </UFormField>
          <UButton
            icon="i-lucide-chevron-up"
            color="neutral"
            variant="ghost"
            :disabled="indiceElemento === 0"
            aria-label="Mover arriba"
            @click="moverElemento(elemento.clienteId, 'arriba')"
          />
          <UButton
            icon="i-lucide-chevron-down"
            color="neutral"
            variant="ghost"
            :disabled="indiceElemento === elementos.length - 1"
            aria-label="Mover abajo"
            @click="moverElemento(elemento.clienteId, 'abajo')"
          />
          <UTooltip
            :text="motivoNoBorrable(elemento.subtemas.map(s => s.clienteId))"
            :disabled="!motivoNoBorrable(elemento.subtemas.map(s => s.clienteId))"
          >
            <UButton
              :icon="motivoNoBorrable(elemento.subtemas.map(s => s.clienteId)) ? 'i-lucide-lock' : 'i-lucide-trash-2'"
              color="neutral"
              variant="ghost"
              :disabled="Boolean(motivoNoBorrable(elemento.subtemas.map(s => s.clienteId)))"
              :aria-label="motivoNoBorrable(elemento.subtemas.map(s => s.clienteId)) ?? 'Eliminar tema'"
              @click="eliminarElemento(elemento.clienteId)"
            />
          </UTooltip>
        </div>

        <UFormField
          v-if="!elemento.subtemas.length"
          label="Duración del tema entero (sesiones)"
          class="mb-3 max-w-xs"
          help="Si añades puntos del tema, la duración pasa a ser la suma de cada uno."
        >
          <UInput
            v-model.number="elemento.duracionSesiones"
            type="number"
            step="0.5"
            min="0.5"
            class="w-full"
          />
        </UFormField>

        <div class="flex flex-col gap-2 pl-4">
          <div
            v-for="(subtema, indiceSubtema) in elemento.subtemas"
            :key="subtema.clienteId"
            class="grid items-end gap-3 sm:grid-cols-[1fr_10rem_auto_auto_auto]"
          >
            <UFormField label="Punto del tema">
              <UInput
                v-model="subtema.nombre"
                placeholder="Ecuaciones de primer grado"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Duración (sesiones)">
              <UInput
                v-model.number="subtema.duracionSesiones"
                type="number"
                step="0.5"
                min="0.5"
                class="w-full"
              />
            </UFormField>

            <UButton
              icon="i-lucide-chevron-up"
              color="neutral"
              variant="ghost"
              :disabled="indiceSubtema === 0"
              aria-label="Mover arriba"
              @click="moverSubtema(elemento.clienteId, subtema.clienteId, 'arriba')"
            />
            <UButton
              icon="i-lucide-chevron-down"
              color="neutral"
              variant="ghost"
              :disabled="indiceSubtema === elemento.subtemas.length - 1"
              aria-label="Mover abajo"
              @click="moverSubtema(elemento.clienteId, subtema.clienteId, 'abajo')"
            />
            <UTooltip
              :text="motivoNoBorrable([subtema.clienteId])"
              :disabled="!motivoNoBorrable([subtema.clienteId])"
            >
              <UButton
                :icon="motivoNoBorrable([subtema.clienteId]) ? 'i-lucide-lock' : 'i-lucide-trash-2'"
                color="neutral"
                variant="ghost"
                :disabled="Boolean(motivoNoBorrable([subtema.clienteId]))"
                :aria-label="motivoNoBorrable([subtema.clienteId]) ?? 'Eliminar punto del tema'"
                @click="eliminarSubtema(elemento.clienteId, subtema.clienteId)"
              />
            </UTooltip>
          </div>

          <UButton
            icon="i-lucide-plus"
            color="neutral"
            variant="subtle"
            size="sm"
            class="self-start"
            @click="agregarSubtema(elemento.clienteId)"
          >
            Añadir punto del tema
          </UButton>
        </div>
      </template>

      <div
        v-else
        class="grid items-end gap-3 sm:grid-cols-[8rem_1fr_10rem_auto_auto_auto]"
      >
        <p class="text-sm text-muted">
          {{ etiquetaTipoSuelto[elemento.tipo] }}
        </p>

        <UFormField label="Nombre">
          <UInput
            v-model="elemento.nombre"
            placeholder="Examen parcial 2ª evaluación"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Duración (sesiones)">
          <UInput
            v-model.number="elemento.duracionSesiones"
            type="number"
            step="0.5"
            min="0.5"
            class="w-full"
          />
        </UFormField>

        <UButton
          icon="i-lucide-chevron-up"
          color="neutral"
          variant="ghost"
          :disabled="indiceElemento === 0"
          aria-label="Mover arriba"
          @click="moverElemento(elemento.clienteId, 'arriba')"
        />
        <UButton
          icon="i-lucide-chevron-down"
          color="neutral"
          variant="ghost"
          :disabled="indiceElemento === elementos.length - 1"
          aria-label="Mover abajo"
          @click="moverElemento(elemento.clienteId, 'abajo')"
        />
        <UTooltip
          :text="motivoNoBorrable([elemento.clienteId])"
          :disabled="!motivoNoBorrable([elemento.clienteId])"
        >
          <UButton
            :icon="motivoNoBorrable([elemento.clienteId]) ? 'i-lucide-lock' : 'i-lucide-trash-2'"
            color="neutral"
            variant="ghost"
            :disabled="Boolean(motivoNoBorrable([elemento.clienteId]))"
            :aria-label="motivoNoBorrable([elemento.clienteId]) ?? 'Eliminar elemento'"
            @click="eliminarElemento(elemento.clienteId)"
          />
        </UTooltip>
      </div>
    </div>

    <div class="mb-8 flex flex-wrap gap-2">
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="subtle"
        @click="agregarTema()"
      >
        Añadir tema
      </UButton>

      <UButton
        v-for="opcion in opcionesTipoSuelto"
        :key="opcion.tipo"
        icon="i-lucide-plus"
        color="neutral"
        variant="subtle"
        @click="agregarElementoSuelto(opcion.tipo)"
      >
        {{ opcion.etiqueta }}
      </UButton>

      <ImportarTemarioExcel @importar="importarElementos" />
    </div>

    <UAlert
      v-if="avisoImportacion"
      role="status"
      color="success"
      variant="subtle"
      icon="i-lucide-check"
      :title="avisoImportacion"
      class="mb-6"
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      :title="errorMessage"
      class="mb-6"
    />

    <div class="flex justify-between">
      <UButton
        to="/dashboard"
        color="neutral"
        variant="ghost"
        leading-icon="i-lucide-arrow-left"
        :disabled="guardando || eliminando"
      >
        Cancelar
      </UButton>

      <div class="flex gap-3">
        <UButton
          color="error"
          variant="subtle"
          :loading="eliminando"
          @click="eliminarAsignatura"
        >
          Eliminar asignatura
        </UButton>

        <UButton
          :loading="guardando"
          @click="guardar"
        >
          Guardar cambios
        </UButton>
      </div>
    </div>

    <UModal
      v-model:open="modalRecolocarAbierto"
      title="Recolocar el reparto"
      :dismissible="!recolocando"
    >
      <template #body>
        <div class="flex flex-col gap-4">
          <p class="text-sm text-muted">
            Esta asignatura ya está repartida. Con el temario nuevo, las sesiones quedarán así a partir de hoy.
            Las sesiones anteriores y las ya impartidas no se tocan.
          </p>
          <ResumenRedistribucion :previews="previewsRecolocacion" />
          <UAlert
            v-if="errorRecolocacion"
            color="error"
            variant="subtle"
            :title="errorRecolocacion"
          />
        </div>
      </template>

      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="recolocando"
          @click="modalRecolocarAbierto = false"
        >
          Seguir editando
        </UButton>
        <UButton
          :loading="recolocando"
          @click="confirmarRecolocacion"
        >
          Guardar y recolocar
        </UButton>
      </template>
    </UModal>
  </UContainer>
</template>
