import { Icon } from '../../ui/Icon'
import s from './PlayerBar.module.css'

/**
 * Player bar (desktop) and mini player (phone), UX spec §10. Static frame: build-plan step 9
 * connects it to the Player adapters, the Stack and drops.
 */
export function PlayerBar() {
  return (
    <>
      <section className={s.pbar} data-drop="player" aria-label="Player">
        <div className={s.now}>
          <span className={s.disc} />
          <div>
            <div className={s.t}>Nothing playing</div>
            <div className={s.a}>Put a record on from the room or Play</div>
          </div>
        </div>
        <div className={s.ctrls}>
          <button type="button" aria-label="Previous track" disabled>
            <Icon name="prev" size={18} />
          </button>
          <button type="button" className={s.pp} aria-label="Play" disabled>
            <Icon name="playFill" size={20} />
          </button>
          <button type="button" aria-label="Next track" disabled>
            <Icon name="next" size={18} />
          </button>
        </div>
        <div className={s.right} />
      </section>
      <section className={s.mini} data-drop="player" aria-label="Player">
        <span className={s.disc} />
        <div className={s.m}>
          <div className={s.t}>Nothing playing</div>
          <div className={s.a}>Tap a record to put it on</div>
        </div>
      </section>
    </>
  )
}
