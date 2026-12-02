<script setup lang="ts">
import type { ElementoTemarioWizard } from '~/stores/cursoWizard.types'
import { importarTemario, resumenImportacion, type Celda, type ResultadoImportacion } from '~/utils/importarTemario'

// Botón "Importar desde Excel": lee un .xlsx en el navegador, enseña qué se
// va a añadir (o qué filas están mal) y lo entrega al editor del temario.
// No guarda nada: la profesora lo revisa en el editor y guarda como siempre.
const emit = defineEmits<{
  importar: [elementos: ElementoTemarioWizard[]]
}>()

const abierto = ref(false)
const idArchivo = useId()
const leyendo = ref(false)
const errorLectura = ref('')
const hojas = ref<{ nombre: string, filas: Celda[][] }[]>([])
const hojaElegida = ref('')

const resultado = computed<ResultadoImportacion | null>(() => {
  const hoja = hojas.value.find(h => h.nombre === hojaElegida.value)
  return hoja ? importarTemario(hoja.filas) : null
})

const resumen = computed(() => resultado.value ? resumenImportacion(resultado.value.elementos) : null)

function contar(n: number, singular: string, plural: string) {
  return `${n} ${n === 1 ? singular : plural}`
}

function sesionesTexto(n: number) {
  return `${String(n).replace('.', ',')} ${n === 1 ? 'sesión' : 'sesiones'}`
}

// "Se añadirán 2 temas (5 puntos) y 1 elemento suelto: 9,5 sesiones en total."
const textoResumen = computed(() => {
  if (!resumen.value) return ''
  const { temas, puntos, sueltos, sesiones } = resumen.value
  const partes = [
    temas ? `${contar(temas, 'tema', 'temas')}${puntos ? ` (${contar(puntos, 'punto', 'puntos')})` : ''}` : '',
    sueltos ? contar(sueltos, 'elemento suelto', 'elementos sueltos') : ''
  ].filter(Boolean)
  return `Se añadirán ${partes.join(' y ')}: ${sesionesTexto(sesiones)} en total.`
})

const sePuedeImportar = computed(() => Boolean(resultado.value?.elementos.length && !resultado.value.errores.length))

function reiniciar() {
  errorLectura.value = ''
  hojas.value = []
  hojaElegida.value = ''
}

watch(abierto, (valor) => {
  if (valor) reiniciar()
})

async function alElegirArchivo(evento: Event) {
  const input = evento.target as HTMLInputElement
  const archivo = input.files?.[0]
  reiniciar()
  if (!archivo) return

  leyendo.value = true
  try {
    // La librería solo se descarga cuando alguien importa.
    const { default: leerExcel } = await import('read-excel-file/browser')
    const leidas = await leerExcel(archivo)
    hojas.value = leidas
      .map(h => ({ nombre: h.sheet, filas: h.data as Celda[][] }))
      .filter(h => h.filas.some(fila => fila.some(c => c !== null && c !== '')))
    if (!hojas.value.length) {
      errorLectura.value = 'El archivo no tiene ninguna hoja con datos.'
      return
    }
    hojaElegida.value = hojas.value[0]!.nombre
  } catch {
    errorLectura.value = 'No se ha podido leer el archivo. Tiene que ser un Excel (.xlsx); desde Google Sheets o Numbers, descárgalo o expórtalo como Excel.'
  } finally {
    leyendo.value = false
    // Para que volver a elegir el mismo archivo (ya corregido) se lea otra vez.
    input.value = ''
  }
}

function importar() {
  if (!resultado.value || !sePuedeImportar.value) return
  emit('importar', resultado.value.elementos)
  abierto.value = false
}
</script>

<template>
  <UButton
    icon="i-lucide-file-spreadsheet"
    color="neutral"
    variant="subtle"
    @click="abierto = true"
  >
    Importar desde Excel
  </UButton>

  <UModal
    v-model:open="abierto"
    title="Importar el temario desde Excel"
  >
    <template #body>
      <div class="flex flex-col gap-4 text-sm">
        <p class="text-muted">
          Una fila por punto del temario, con las columnas <strong>Tema</strong>, <strong>Punto del tema</strong>,
          <strong>Sesiones</strong> y, si quieres, <strong>Tipo</strong> (contenido, repaso, examen, exposición oral u otro).
          Las filas seguidas del mismo tema forman ese tema. Se añade al final del temario y podrás revisarlo antes de guardar.
        </p>

        <UButton
          to="/plantilla-temario.xlsx"
          download="plantilla-temario.xlsx"
          external
          icon="i-lucide-download"
          color="neutral"
          variant="link"
          class="self-start p-0"
        >
          Descargar la plantilla
        </UButton>

        <div class="flex flex-col gap-1">
          <label
            :for="idArchivo"
            class="font-medium"
          >Archivo de Excel (.xlsx)</label>
          <input
            :id="idArchivo"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-1.5 file:text-sm"
            :disabled="leyendo"
            :aria-describedby="`${idArchivo}-ayuda`"
            @change="alElegirArchivo"
          >
          <p
            :id="`${idArchivo}-ayuda`"
            class="text-muted"
          >
            Desde Google Sheets: Archivo › Descargar › Microsoft Excel.
          </p>
        </div>

        <UFormField
          v-if="hojas.length > 1"
          label="Hoja"
        >
          <USelect
            v-model="hojaElegida"
            :items="hojas.map(h => h.nombre)"
            class="w-full"
          />
        </UFormField>

        <UAlert
          v-if="errorLectura"
          role="alert"
          color="error"
          variant="subtle"
          :title="errorLectura"
        />

        <div
          v-if="resultado?.errores.length"
          role="alert"
          class="rounded-lg border border-error/40 p-3 text-error"
        >
          <p class="mb-1 font-medium">
            Corrige estas filas en el Excel y vuelve a elegir el archivo:
          </p>
          <ul class="list-disc pl-5">
            <li
              v-for="error in resultado.errores"
              :key="`${error.fila}-${error.mensaje}`"
            >
              Fila {{ error.fila }}: {{ error.mensaje }}
            </li>
          </ul>
        </div>

        <div
          v-else-if="resultado"
          role="status"
          class="rounded-lg border border-default p-3"
        >
          <p class="mb-2 font-medium">
            {{ textoResumen }}
          </p>
          <ul class="max-h-64 list-disc overflow-y-auto pl-5 text-muted">
            <li
              v-for="elemento in resultado.elementos"
              :key="elemento.clienteId"
            >
              <template v-if="elemento.clase === 'tema'">
                <span class="text-default">{{ elemento.nombre }}</span>
                <template v-if="elemento.subtemas.length">
                  : {{ elemento.subtemas.map(s => `${s.nombre} (${sesionesTexto(s.duracionSesiones)})`).join(', ') }}
                </template>
                <template v-else>
                  ({{ sesionesTexto(elemento.duracionSesiones) }})
                </template>
              </template>
              <template v-else>
                <span class="text-default">{{ elemento.nombre }}</span> ({{ sesionesTexto(elemento.duracionSesiones) }})
              </template>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <template #footer>
      <UButton
        color="neutral"
        variant="ghost"
        @click="abierto = false"
      >
        Cancelar
      </UButton>
      <UButton
        :disabled="!sePuedeImportar"
        :loading="leyendo"
        @click="importar"
      >
        Añadir al temario
      </UButton>
    </template>
  </UModal>
</template>
