import { createFileRoute } from '@tanstack/react-router';
import { NewAppView } from '@/features/topics/index.ts';

export const Route = createFileRoute('/s/$space/new-app')({ component: NewAppView });
