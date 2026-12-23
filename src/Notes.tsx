import { useState } from 'react'
import { NotebookPen, Plus, Search, Trash2 } from 'lucide-react'
import { ApiError, request } from './api'
import type { Notebook, Note } from './models'
import { Dialog } from './Dialog'

const blank: Note = { id: 'new', title: '', body: '', updatedAt: 0 }
function Editor({
  note,
  close,
  save,
}: {
  note: Note
  close: () => void
  save: (draft: Note, remove: boolean) => Promise<void>
}) {
  const [draft, setDraft] = useState(note)
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function cancel() {
    if (busy) return
    if (confirm) setConfirm(null)
    else if (note.title !== draft.title || note.body !== draft.body) setConfirm('discard')
    else close()
  }
  async function commit(remove = false) {
    setBusy(true)
    setError('')
    try {
      await save(draft, remove)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
      setConfirm(null)
    }
  }
  const label = note.id === 'new' ? 'New note' : 'Edit note'
  return (
    <Dialog label={label} close={cancel}>
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && !confirm) void commit()
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 's') {
            e.preventDefault()
            e.currentTarget.requestSubmit()
          }
        }}
      >
        <div hidden={!!confirm}>
          <div className="editor-label">{label}</div>
          <input
            className="title"
            aria-label="Title"
            placeholder="Untitled"
            maxLength={120}
            value={draft.title}
            disabled={busy}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
          <textarea
            aria-label="Note text"
            placeholder="Start writing…"
            maxLength={30000}
            value={draft.body}
            disabled={busy}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            {note.id !== 'new' && (
              <button
                type="button"
                className="icon danger mr-auto"
                disabled={busy}
                aria-label="Delete note"
                onClick={() => setConfirm('delete')}
              >
                <Trash2 size={19} />
              </button>
            )}
            <button type="button" className="btn back" disabled={busy} onClick={cancel}>
              Cancel
            </button>
            <button
              className="btn primary"
              disabled={busy || !(draft.title.trim() || draft.body.trim())}
            >
              Save note
            </button>
          </div>
        </div>
      </form>
      {confirm && (
        <section className="confirm">
          <h2>{confirm === 'delete' ? 'Delete this note?' : 'Discard changes?'}</h2>
          <p>
            {confirm === 'delete'
              ? 'This will permanently remove the note.'
              : 'Your unsaved changes will be lost.'}
          </p>
          <div className="actions">
            <button className="btn back" disabled={busy} onClick={cancel}>
              Keep editing
            </button>
            <button
              className="btn destructive"
              disabled={busy}
              onClick={() => (confirm === 'delete' ? void commit(true) : close())}
            >
              {confirm === 'delete' ? 'Delete' : 'Discard'}
            </button>
          </div>
        </section>
      )}
    </Dialog>
  )
}

export function Notes({
  data,
  update,
  expired,
}: {
  data: Notebook
  update: (data: Notebook) => void
  expired: () => void
}) {
  const [editing, edit] = useState<Note | null>(null)
  const [query, search] = useState('')
  const keyword = query.trim().toLowerCase()
  const visible = data.notes
    .filter((n) => (n.title + ' ' + n.body).toLowerCase().includes(keyword))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  async function save(draft: Note, remove: boolean) {
    try {
      update(
        await request<Notebook>('notes/' + draft.id, remove ? 'DELETE' : 'PUT', draft, data.accountId),
      )
      edit(null)
      search('')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) expired()
      else throw err
    }
  }
  return (
    <main className="library">
      <div className="toolbar">
        <h1>My notes</h1>
        {data.notes.length > 0 && (
          <label className="search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        <button className="btn primary" onClick={() => edit(blank)}>
          <Plus size={19} />
          New note
        </button>
      </div>
      {!data.notes.length ? (
        <section className="empty">
          <img src="/notebook.svg" alt="" />
          <h2>Your notebook is empty</h2>
          <button className="link" onClick={() => edit(blank)}>
            <NotebookPen size={18} />
            Write your first note
          </button>
        </section>
      ) : !visible.length ? (
        <section className="empty">
          <h2>No matching notes</h2>
          <button className="link" onClick={() => search('')}>
            Clear search
          </button>
        </section>
      ) : (
        <section className="cards">
          {visible.map((note) => (
            <button key={note.id} className="note" onClick={() => edit(note)}>
              <h2 className="line-clamp-2">{note.title || 'Untitled'}</h2>
              <p className="line-clamp-5 whitespace-pre-wrap">{note.body}</p>
              <time>
                {new Date(note.updatedAt).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </button>
          ))}
        </section>
      )}
      {editing && <Editor note={editing} close={() => edit(null)} save={save} />}
    </main>
  )
}
