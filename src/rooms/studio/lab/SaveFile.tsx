import { useState } from 'react'
import { saveProjectFile } from './file'
import type { Project } from './project'

export function SaveFile({ project, small }: { project: Project; small?: boolean }) {
  const [state, setState] = useState<{ busy?: boolean; bad?: string; of?: Project }>({})
  return (
    <>
      <button
        type="button"
        className={small ? 'small' : ''}
        disabled={state.busy}
        onClick={async () => {
          setState({ busy: true })
          try {
            const { lost } = await saveProjectFile(project)
            setState({ of: project, bad: lost ? `${lost} of its sounds couldn't be read, so ${lost === 1 ? "it isn't" : "they aren't"} in the file.` : undefined })
          } catch (e) {
            setState({ bad: `The file wasn't saved: ${e instanceof Error ? e.message : String(e)}` })
          }
        }}
      >
        {state.busy ? 'Saving…' : state.of === project ? '✓ Sent to Downloads' : 'Save as a file'}
      </button>
      {state.bad && <span className="bad small-text">{state.bad}</span>}
    </>
  )
}
