import { redirect } from '@sveltejs/kit';

// The dashboard opens on Programs by default.
export const load = () => redirect(307, '/dashboard/programs');
