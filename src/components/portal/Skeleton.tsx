/**
 * What shows while a page is on its way: the page's own frame, unlit. Hairline
 * panels the size of the real ones, so nothing jumps when the content lands.
 * CSS only; it stays still with reduced motion.
 */
type Shape = 'stats' | 'list' | 'form' | 'chart' | 'panels'

const SHAPES: [RegExp, Shape][] = [
  [/^\/portal\/admin$/, 'stats'],
  [/\/labs$/, 'chart'],
  [/\/(clients|checkins|meal-plans|documents|meal-plan|access)$/, 'list'],
  [/\/(new|goals|protocol|notes|contract|intake|plans|markers|checkin)$/, 'form'],
]

const Bar = ({ w, h = 10 }: { w: string; h?: number }) => <i className="blp-bone" style={{ width: w, height: h }} />

function PanelBones({ rows = 3, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="blp-panel">
      <div className="blp-panel-head">
        <Bar w="7.5rem" h={8} />
      </div>
      {tall ? (
        <div className="blp-panel-body">
          <Bar w="100%" h={150} />
        </div>
      ) : (
        <div className="blp-rows">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="blp-row grid-cols-1">
              <Bar w={['42%', '56%', '34%'][i % 3]} h={13} />
              <Bar w={['68%', '47%', '60%'][i % 3]} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Skeleton({ path, section }: { path: string; section: boolean }) {
  const shape = SHAPES.find(([test]) => test.test(path))?.[1] ?? 'panels'
  const body = (
    <>
      {shape === 'stats' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="blp-panel flex min-h-[132px] flex-col justify-between p-5">
              <Bar w="70%" h={8} />
              <Bar w="45%" h={24} />
            </div>
          ))}
        </div>
      )}
      {shape === 'chart' ? (
        <>
          <PanelBones tall />
          <PanelBones tall />
        </>
      ) : (
        <>
          <PanelBones rows={shape === 'list' ? 6 : 3} />
          {shape !== 'list' && <PanelBones />}
        </>
      )}
    </>
  )
  return (
    <div data-skeleton="" role="status" aria-live="polite" className={section ? 'space-y-8' : 'bl-wrap pb-24 pt-8 md:pt-12'}>
      <span className="sr-only">Loading</span>
      {section ? (
        body
      ) : (
        <div aria-hidden="true">
          <Bar w="5rem" h={9} />
          <div className="mt-4">
            <Bar w="min(16rem, 60%)" h={30} />
          </div>
          <span className="bl-rule mt-7" />
          <div className="mt-8 space-y-8">{body}</div>
        </div>
      )}
    </div>
  )
}
