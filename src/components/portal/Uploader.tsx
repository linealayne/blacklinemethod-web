'use client'

import { useId, useState } from 'react'

/** The storage client is only needed once a file is picked, so it is not in the page's first load. */
const storageClient = () => import('@/lib/supabase/client')

/**
 * Sends one file straight from the browser to a private storage bucket,
 * under the signed-in person's own session, then leaves its path in hidden
 * fields for the surrounding form to save. Storage policies decide whether
 * the folder is theirs to write to. Files never pass through the web server.
 */
export function Uploader({
  bucket,
  folder,
  accept,
  maxMb,
  label,
  help,
  pathName = 'file_path',
  fileName = 'file_name',
  required = false,
}: {
  bucket: 'lab-files' | 'checkin-photos' | 'documents'
  /** the folder the file goes in, for example a client id or library/<admin id> */
  folder: string
  accept: string
  maxMb: number
  label: string
  help?: string
  pathName?: string
  fileName?: string
  required?: boolean
}) {
  const id = useId()
  const [state, setState] = useState<{ status: 'idle' | 'working' | 'done' | 'error'; message?: string; path?: string; name?: string; size?: number; type?: string }>({ status: 'idle' })

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > maxMb * 1024 * 1024) {
      setState({ status: 'error', message: `That file is larger than ${maxMb} MB.` })
      event.target.value = ''
      return
    }
    setState({ status: 'working', message: 'Uploading' })
    const safe = file.name.normalize('NFKD').replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').slice(-80) || 'file'
    const path = `${folder}/${crypto.randomUUID()}-${safe}`
    const { createClient } = await storageClient()
    const { error } = await createClient().storage.from(bucket).upload(path, file, { contentType: file.type || undefined, upsert: false })
    if (error) {
      setState({ status: 'error', message: 'The upload was not accepted. Check the file type and try again.' })
      event.target.value = ''
      return
    }
    setState({ status: 'done', message: `Uploaded: ${file.name}`, path, name: file.name, size: file.size, type: file.type })
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block font-sans text-[10px] uppercase tracking-[0.2em] text-label">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={onChange}
        onPointerDown={() => void storageClient()}
        onFocus={() => void storageClient()}
        disabled={state.status === 'working'}
        required={required && state.status !== 'done'}
        aria-describedby={`${id}-help`}
        className="blp-text block w-full min-w-0 file:mr-4 file:h-11 file:cursor-pointer file:border file:border-solid file:border-hairline file:bg-transparent file:px-4 file:font-sans file:text-[10px] file:font-medium file:uppercase file:tracking-[0.2em] file:text-offwhite"
      />
      <input type="hidden" name={pathName} value={state.path ?? ''} />
      <input type="hidden" name={fileName} value={state.name ?? ''} />
      <input type="hidden" name="file_size" value={state.size ?? ''} />
      <input type="hidden" name="file_type" value={state.type ?? ''} />
      <p id={`${id}-help`} className="blp-help" data-tone={state.status === 'error' ? 'error' : undefined} role="status" aria-live="polite">
        {state.message ?? help ?? ' '}
      </p>
    </div>
  )
}
