import { useContext, type ComponentProps } from 'react';
import { QuantityField as BaseQuantityField } from '../../components/QuantityField';
import { RowFeedback } from './PumpFieldRow';

export function QuantityField(props: ComponentProps<typeof BaseQuantityField>) {
  const feedback = useContext(RowFeedback);
  return <BaseQuantityField {...props} wideFeedback showFixedUnit={feedback !== undefined}
    feedbackId={props.field ? feedback?.get(props.field) : undefined} />;
}
