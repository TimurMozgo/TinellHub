import { SavedOffers } from '@/components/folder/SavedOffers';
import { PageHeader } from '@/components/layout/PageHeader';

export const SavedPage = () => (
  <div>
    <PageHeader title="Сохранённые" subtitle="Офферы, с которыми вы работаете" />
    <SavedOffers />
  </div>
);
