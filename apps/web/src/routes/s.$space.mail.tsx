import { createFileRoute } from '@tanstack/react-router';
import { read } from '@/console/api.ts';
import { MailPage, type Mail } from '@/mail/index.ts';

/** « Courrier »: what matters in every mailbox of the person (spec 095). */
export const Route = createFileRoute('/s/$space/mail')({
  loader: ({ params }) => read<Mail>(`/v1/spaces/${params.space}/mail`),
  component: () => <MailPage mail={Route.useLoaderData()} />,
});
