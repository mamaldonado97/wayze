import { useId, useState, type ReactNode } from 'react';
import { useSpeechSynthesis } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { Button, Card } from '../../../shared/ui';
import type { GuideSectionView } from '../model/placeView';
import styles from './itinerary.module.css';

interface GuideCardProps {
  /** The place's short description, which leads the card. */
  readonly description: string | undefined;
  readonly sections: readonly GuideSectionView[];
  /** Below everything, for example how to add a guide when there is none. */
  readonly footer?: ReactNode;
}

function ListenControls({
  description,
  sections,
}: Pick<GuideCardProps, 'description' | 'sections'>) {
  const speech = useSpeechSynthesis();
  if (!speech.isSupported) {
    return null;
  }
  const fullText = [description, ...sections.map((section) => `${section.title}. ${section.text}`)]
    .filter((text) => text !== undefined)
    .join(' ');
  return (
    <div className={styles.listenControls}>
      {speech.status === 'idle' && (
        <Button
          variant="secondary"
          iconName="play"
          onClick={() => {
            speech.speak(fullText);
          }}
        >
          {es.place.listen}
        </Button>
      )}
      {speech.status === 'speaking' && (
        <Button variant="secondary" iconName="pause" onClick={speech.pause}>
          {es.place.pause}
        </Button>
      )}
      {speech.status === 'paused' && (
        <Button variant="secondary" iconName="play" onClick={speech.resume}>
          {es.place.resume}
        </Button>
      )}
      {speech.status !== 'idle' && (
        <Button variant="ghost" iconName="stop" onClick={speech.stop}>
          {es.place.stopListening}
        </Button>
      )}
    </div>
  );
}

/**
 * What the place is: its description and, with a guide, "Te lo cuenta el
 * guía" (the first section, the rest on demand, and listening in Spanish).
 */
export function GuideCard({ description, sections, footer }: GuideCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const restId = useId();
  const [firstSection, ...otherSections] = sections;
  if (description === undefined && firstSection === undefined && footer === undefined) {
    return null;
  }
  return (
    <Card title={firstSection === undefined ? es.place.aboutTitle : es.place.guideTitle}>
      {firstSection !== undefined && (
        <ListenControls description={description} sections={sections} />
      )}
      {description !== undefined && <p className={styles.guideText}>{description}</p>}
      {firstSection !== undefined && (
        <>
          <h3 className={styles.guideHeading}>{firstSection.title}</h3>
          <p className={styles.guideText}>{firstSection.text}</p>
        </>
      )}
      <div id={restId} hidden={!isExpanded}>
        {otherSections.map((section) => (
          <div key={section.title}>
            <h3 className={styles.guideHeading}>{section.title}</h3>
            <p className={styles.guideText}>{section.text}</p>
          </div>
        ))}
      </div>
      {otherSections.length > 0 && (
        <Button
          variant="ghost"
          aria-expanded={isExpanded}
          aria-controls={restId}
          onClick={() => {
            setIsExpanded(!isExpanded);
          }}
        >
          {isExpanded ? es.place.readLess : es.place.readMore}
        </Button>
      )}
      {footer}
    </Card>
  );
}
