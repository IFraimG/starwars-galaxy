// Every record contains both the text and its local files. Read only this
// marker's records, including when different markers share the same name.
function planetNoteRecords(planetId, note) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('starwars-galaxy.notes', 1)
    open.onupgradeneeded = () => {
      const notes = open.result.createObjectStore('notes', { autoIncrement: true })
      notes.createIndex('planetId', 'planetId')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const transaction = db.transaction('notes', note ? 'readwrite' : 'readonly')
        const notes = transaction.objectStore('notes')
        if (note) notes.add({ ...note, planetId })
        const records = notes.index('planetId').getAll(planetId)
        transaction.oncomplete = () => resolve(records.result.reverse())
        transaction.onabort = () => reject(transaction.error)
      } catch (error) {
        reject(error)
      } finally {
        // Existing transactions finish before the connection closes.
        db.close()
      }
    }
  })
}

const noteDialog = $('noteDialog'), noteForm = $('noteForm'), noteList = $('noteList')
const notePreviews = $('notePreviews'), noteImages = $('noteImages')
const selectedImages = new Map()
let notePlanet = null
function clearNoteImages(container) {
  for (const image of container.querySelectorAll('img')) URL.revokeObjectURL(image.src)
  container.replaceChildren()
}

function noteImage(file) {
  const image = document.createElement('img')
  image.alt = file.name
  image.src = URL.createObjectURL(file)
  return image
}

function showPlanetNotes(records, error = '') {
  clearNoteImages(noteList)
  $('jumpNotes').hidden = !records.length
  $('jumpNotes').textContent = 'К заметкам · ' + records.length
  noteList.textContent = error
  for (const { title, body, images } of records) {
    const article = document.createElement('article')
    const heading = document.createElement('h3'), text = document.createElement('p')
    heading.textContent = title
    text.textContent = body
    article.append(heading, text)
    for (const file of images) article.append(noteImage(file))
    noteList.append(article)
  }
  positionTip(notePlanet.x, notePlanet.y)
  updateMore()
}

async function setNotePlanet(point, x, y) {
  clearNoteImages(noteList)
  $('planetNotes').hidden = !point
  $('jumpNotes').hidden = true
  notePlanet = point ? { point, x, y } : null
  if (!point) return

  // A read may finish after the user has already opened a different card.
  const view = notePlanet
  try {
    const records = await planetNoteRecords(point.id)
    if (notePlanet === view) showPlanetNotes(records)
  } catch {
    if (notePlanet === view) showPlanetNotes([], 'Не удалось прочитать заметки в этом браузере.')
  }
}

$('jumpNotes').onclick = () => {
  noteList.scrollIntoView({ block: 'start' })
  $('details').focus({ preventScroll: true })
}

$('addNote').onclick = () => {
  $('notePlanetName').textContent = notePlanet.point.name + ' · ' + notePlanet.point.cell
  noteDialog.showModal()
  $('noteFields').scrollTop = 0
}
$('cancelNote').onclick = () => noteDialog.close()
// Map shortcuts and the card's outside-click handler must ignore the editor.
noteDialog.onpointerdown = noteDialog.onkeydown = (event) => event.stopPropagation()
noteDialog.oncancel = (event) => {
  if (noteForm.inert) event.preventDefault()
}
noteDialog.onclose = () => {
  noteForm.reset()
  selectedImages.clear()
  clearNoteImages(notePreviews)
  $('noteError').textContent = ''
}

noteImages.onchange = () => {
  $('noteError').textContent = ''
  for (const file of noteImages.files) {
    if (!file.type.startsWith('image/')) {
      $('noteError').textContent = 'Можно прикрепить только изображения.'
      continue
    }
    const remove = document.createElement('button')
    const preview = noteImage(file)
    remove.type = 'button'
    remove.title = 'Убрать ' + file.name
    remove.setAttribute('aria-label', remove.title)
    remove.append(preview)
    remove.onclick = () => {
      selectedImages.delete(preview)
      URL.revokeObjectURL(preview.src)
      remove.remove()
      $('noteError').textContent = ''
    }
    // Keep the original File while allowing further selections in the picker.
    selectedImages.set(preview, file)
    notePreviews.append(remove)
  }
  noteImages.value = ''
  notePreviews.lastElementChild?.scrollIntoView({ block: 'nearest' })
}

noteForm.onsubmit = async (event) => {
  event.preventDefault()
  if (noteForm.inert) return
  const title = $('noteTitle').value.trim(), body = $('noteBody').value.trim()
  if (!title || !body) {
    $('noteError').textContent = 'Заполните заголовок и текст заметки.'
    $(title ? 'noteBody' : 'noteTitle').focus()
    return
  }
  const view = notePlanet
  const images = [...selectedImages.values()]
  noteForm.inert = true
  $('noteError').textContent = ''
  try {
    await Promise.all(Array.from(selectedImages.keys(), (image) => image.decode()))
    const records = await planetNoteRecords(view.point.id, { title, body, images })
    noteDialog.close()
    if (view === notePlanet) {
      showPlanetNotes(records)
      $('planetNotes').scrollIntoView({ block: 'start' })
    }
  } catch (error) {
    $('noteError').textContent = error?.name === 'EncodingError'
      ? 'Не удалось открыть изображение. Уберите повреждённый файл и попробуйте снова.'
      : 'Не удалось сохранить заметку. Проверьте доступ и свободное место в хранилище браузера.'
  } finally {
    noteForm.inert = false
  }
}
