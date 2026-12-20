import { createFileRoute } from '@tanstack/react-router';
import { NewAppView } from '@/console/NewAppView.tsx';

export const Route = createFileRoute('/s/$space/new-app')({ component: NewAppView });
