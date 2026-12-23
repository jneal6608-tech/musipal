import { DrillPage } from '../../../ui/DrillPage'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { Readout } from '../parts'
import { useSinger } from '../singer'

export function Tuner() {
  const s = useSinger()
  return (
    <DrillPage room="voice" title="🎯 Live tuner" intro="Sing anything and see which note it is." mic>
      <div className="card">
        <Readout live={s.live} />
        <button type="button" className={s.running ? '' : 'primary'} onClick={() => (s.running ? s.stop() : s.start().catch(() => {}))}>
          {s.running ? 'Stop' : 'Start listening'}
        </button>
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      <Why>
        The needle shows how many <Term id="cents">cents</Term> you are from the nearest note. The green zone is within 25
        cents, which most listeners hear as in tune.
      </Why>
    </DrillPage>
  )
}
