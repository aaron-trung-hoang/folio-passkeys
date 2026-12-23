export interface Note {
  id: string
  title: string
  body: string
  updatedAt: number
}

export interface Notebook {
  user: string
  accountId: string
  notes: Note[]
  expires: number
}
