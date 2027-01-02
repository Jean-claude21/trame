import { createFileRoute } from '@tanstack/react-router';
import { Everything } from '@/features/frame/index.ts';

export const Route = createFileRoute('/s/$space/apps')({ component: Everything });
