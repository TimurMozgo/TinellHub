import { Compass } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export const NotFoundPage = () => {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center">
      <EmptyState
        icon={<Compass className="h-9 w-9" />}
        title="Страница не найдена"
        text="Похоже, такой страницы нет. Вернитесь к офферам."
        action={<Button onClick={() => navigate('/offers', { replace: true })}>К офферам</Button>}
      />
    </div>
  );
};
