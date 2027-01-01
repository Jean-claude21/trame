import { createFileRoute } from '@tanstack/react-router';
import { Everything } from '@/console/Everything.tsx';

export const Route = createFileRoute('/s/$space/apps')({ component: Everything });
