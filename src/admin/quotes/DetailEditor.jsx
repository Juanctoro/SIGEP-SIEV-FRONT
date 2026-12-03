import { useEffect, useRef, useState } from 'react'
import Quill from 'quill'
import 'quill/dist/quill.snow.css'
import './detailEditor.css'

const RICH_DETAIL_PREFIX = 'siev-rich-text:'

export default function DetailEditor({ value, onChange, error }) {
  const hostRef = useRef(null)
  const editorRef = useRef(null)
  const [inTable, setInTable] = useState(false)
  const initialValue = useRef(value)
  const onChangeRef = useRef(onChange)

  useEffect(() => { onChangeRef.current = onChange }, [onChange])

  useEffect(() => {
    const host = hostRef.current
    const container = document.createElement('div')
    host.appendChild(container)
    const editor = new Quill(container, {
      theme: 'snow',
      placeholder: 'Describe el servicio o suministro que se cotiza…',
      formats: ['bold', 'italic', 'underline', 'list', 'table'],
      modules: { toolbar: [['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }]], table: true },
    })
    editorRef.current = editor
    editor.root.id = 'qe-detail'
    editor.root.setAttribute('role', 'textbox')
    editor.root.setAttribute('aria-label', 'Detalle')
    editor.root.setAttribute('aria-multiline', 'true')
    host.querySelector('.ql-bold').setAttribute('aria-label', 'Negrita')
    host.querySelector('.ql-italic').setAttribute('aria-label', 'Cursiva')
    host.querySelector('.ql-underline').setAttribute('aria-label', 'Subrayado')
    host.querySelector('.ql-list[value="ordered"]').setAttribute('aria-label', 'Lista numerada')
    host.querySelector('.ql-list[value="bullet"]').setAttribute('aria-label', 'Lista con viñetas')
    if (initialValue.current.startsWith(RICH_DETAIL_PREFIX)) {
      editor.setContents(JSON.parse(initialValue.current.slice(RICH_DETAIL_PREFIX.length)), 'silent')
    } else {
      editor.setText(initialValue.current, 'silent')
    }
    editor.on('text-change', () => {
      const contents = editor.getContents()
      const hasTable = contents.ops.some((op) => op.attributes?.table)
      onChangeRef.current(editor.getText().trim() || hasTable ? RICH_DETAIL_PREFIX + JSON.stringify(contents) : '')
    })
    editor.on('selection-change', (range) => {
      if (range) setInTable(Boolean(editor.getModule('table').getTable(range)[0]))
    })
    return () => { editorRef.current = null; host.replaceChildren() }
  }, [])

  useEffect(() => {
    const root = editorRef.current?.root
    if (!root) return
    root.setAttribute('aria-invalid', String(Boolean(error)))
    if (error) root.setAttribute('aria-describedby', 'qe-detail-error')
    else root.removeAttribute('aria-describedby')
  }, [error])

  function tableAction(action) {
    const editor = editorRef.current
    editor.focus()
    const table = editor.getModule('table')
    if (action === 'insertTable') {
      if (!table.getTable()[0]) {
        const range = editor.getSelection()
        const [line] = editor.getLine(range.index)
        if (line.length() > 1 || editor.getFormat(range).list) {
          // Quill convierte la línea actual en la primera celda si no se separa.
          const end = editor.getIndex(line) + line.length() - 1
          editor.insertText(end, '\n', 'user')
          editor.setSelection(end + 1, 0, 'silent')
          editor.format('list', false, 'user')
        }
        table.insertTable(2, 2)
      }
    } else {
      table[action]()
    }
    setInTable(Boolean(table.getTable()[0]))
  }

  const controls = [
    ['insertTable', 'Insertar tabla', false],
    ['insertRowBelow', 'Agregar fila', true],
    ['insertColumnRight', 'Agregar columna', true],
    ['deleteRow', 'Eliminar fila', true],
    ['deleteColumn', 'Eliminar columna', true],
    ['deleteTable', 'Eliminar tabla', true],
  ]

  return (
    <div className="quote-detail-editor">
      <div ref={hostRef} />
      <div className="quote-table-controls" role="group" aria-label="Controles de tabla">
        {controls.map(([action, label, needsTable]) => (
          <button key={action} type="button" disabled={needsTable ? !inTable : inTable}
            onMouseDown={(event) => event.preventDefault()} onClick={() => tableAction(action)}>{label}</button>
        ))}
      </div>
      <p className="m-0 mt-2 text-[12px] text-[#7a7d8c]">Selecciona una celda para modificar su tabla.</p>
    </div>
  )
}
