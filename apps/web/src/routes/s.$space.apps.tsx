import { createFileRoute } from '@tanstack/react-router';
import { AppsList } from '@/console/AppView.tsx';

export const Route = createFileRoute('/s/$space/apps')({ component: AppsList });
