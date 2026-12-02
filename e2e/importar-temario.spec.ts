import { expect, test } from '@playwright/test'
import { gotoReady, login } from './auth'
import { limpiarDatosDePrueba } from './cleanup'

// Importar el temario desde la plantilla de Excel que se descarga en la
// propia app, guardarlo y comprobar que se ha guardado tal cual.
const nombreAsignatura = `Biología Excel E2E ${Date.now()}`

test.afterEach(async () => {
  await limpiarDatosDePrueba({ asignatura: nombreAsignatura })
})

test('importar el temario desde la plantilla de Excel', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page)

  await gotoReady(page, '/asignaturas/nueva')
  await page.getByLabel('Nombre de la asignatura').fill(nombreAsignatura)
  await page.getByRole('button', { name: 'Crear asignatura' }).click()
  await page.waitForURL(/\/asignaturas\/[0-9a-f-]{36}$/)
  const urlAsignatura = page.url()

  await page.getByRole('button', { name: 'Importar desde Excel' }).click()
  const modal = page.getByRole('dialog')

  // Un archivo que no es un Excel se explica, no se rompe.
  await modal.getByLabel('Archivo de Excel (.xlsx)').setInputFiles({ name: 'temario.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('no soy un excel') })
  await expect(modal.getByText('No se ha podido leer el archivo.', { exact: false })).toBeVisible()
  await expect(modal.getByRole('button', { name: 'Añadir al temario' })).toBeDisabled()

  await modal.getByLabel('Archivo de Excel (.xlsx)').setInputFiles('public/plantilla-temario.xlsx')
  await expect(modal.getByText('Se añadirán 2 temas (2 puntos) y 2 elementos sueltos: 8,5 sesiones en total.')).toBeVisible()
  await modal.getByRole('button', { name: 'Añadir al temario' }).click()
  await expect(page.getByText('Añadidos 4 elementos al final del temario.', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.waitForURL('/dashboard')

  // Al volver a abrir la asignatura, el temario está guardado y en orden.
  await gotoReady(page, urlAsignatura)
  // (Un tema sin puntos se vuelve a cargar como su único punto, con la
  // duración del tema.)
  const valores = (rol: 'textbox' | 'spinbutton', nombre: string) => expect.poll(() =>
    page.getByRole(rol, { name: nombre, exact: true }).evaluateAll(campos => campos.map(c => (c as HTMLInputElement).value)))
  await valores('textbox', 'Tema').toEqual(['1. Los seres vivos', '2. Los hongos'])
  await valores('textbox', 'Punto del tema').toEqual(['Características de los seres vivos', 'La célula', '2. Los hongos'])
  await valores('textbox', 'Nombre').toEqual(['Repaso de los temas 1 y 2', 'Examen primer trimestre'])
  await valores('spinbutton', 'Duración (sesiones)').toEqual(['2', '1.5', '3', '1', '1'])
})
