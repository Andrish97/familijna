// Karta wyjścia w kolumnie „Wyjścia” (ADR-016): nazwa, transporty, stan, podgląd „Teraz” i „Następnie”.
// Ta sama karta w web i desktopie. Zbudowana ze standardowych elementów: karta wewnętrzna, oznaczenie (.tag), ikony.
import type {MessageKey} from '@verseon/i18n';
import {Icon} from './icon';
import {useI18n} from './i18n';

// Kształt zgodny z OutputSummary z @verseon/core (shared-ui nie zależy od core).
type Transport = 'cable' | 'lan' | 'global';
type OutputState = 'coupled' | 'frozen' | 'independent' | 'blackout' | 'disconnected';
interface OutputFrame {title: string; text: string}
export interface OutputCardData {id: string; name: string; transports: Transport[]; state: OutputState; now: OutputFrame | null; next: OutputFrame | null}

const TRANSPORT_ICON: Record<Transport, string> = {cable: 'cable', lan: 'lan', global: 'globe'};
const STATE_TAG: Record<OutputState, string> = {coupled: 'tag--ok', frozen: 'tag--info', independent: 'tag--gold', blackout: 'tag--muted', disconnected: 'tag--bad'};

function Preview({label, frame, testId}: {label: string; frame: OutputFrame | null; testId: string}) {
  const {t} = useI18n();
  return (
    <figure className="output-preview" data-testid={testId}>
      <figcaption>{label}</figcaption>
      {/* Podgląd: mała skala ekranu 16:9. Do czasu runtime prezentacji tytuł i tekst zamiast definicji widoku. */}
      <div className="output-screen" data-blank={frame ? undefined : ''}>
        {frame ? <><b>{frame.title}</b><span>{frame.text}</span></> : <span>{t('output.blank')}</span>}
      </div>
    </figure>
  );
}

export function OutputCard({output}: {output: OutputCardData}) {
  const {t} = useI18n();
  return (
    <article className="card card--inset output-card" data-testid={`output-${output.id}`} aria-label={output.name}>
      <header className="output-head">
        <h3 className="output-name" title={output.name}>{output.name}</h3>
        <span className="output-transports">
          {output.transports.map(tr => {
            const label = t(`output.transport.${tr}` as MessageKey);
            return <span key={tr} role="img" title={label} aria-label={label}><Icon name={TRANSPORT_ICON[tr]} /></span>;
          })}
        </span>
        <span className={'tag ' + STATE_TAG[output.state]} data-testid="output-state">{t(`output.state.${output.state}` as MessageKey)}</span>
      </header>
      <div className="output-previews">
        <Preview label={t('output.now')} frame={output.now} testId="output-now" />
        <Preview label={t('output.next')} frame={output.next} testId="output-next" />
      </div>
    </article>
  );
}
