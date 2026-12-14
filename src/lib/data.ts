export type Program = { id: string; name: string; issued: number; updated: string; tone: string };
export type Certificate = {
	id: string;
	recipient: string;
	email: string;
	program: string;
	issuedAt: string;
	issuedBy: string;
	status: 'Issued' | 'Draft' | 'Revoked';
};

// Placeholder data until certificates are read from Drive / Sheets.
export const programs: Program[] = [
	{ id: 'web', name: 'Web Development', issued: 128, updated: '2 min ago', tone: 'blue' },
	{ id: 'data', name: 'Data Science', issued: 86, updated: '5 hours ago', tone: 'green' },
	{ id: 'design', name: 'UI/UX Design', issued: 54, updated: 'Yesterday, 2:20 pm', tone: 'purple' },
	{ id: 'cloud', name: 'Cloud Computing', issued: 41, updated: 'Yesterday, 9:30 pm', tone: 'amber' },
	{ id: 'sec', name: 'Cyber Security', issued: 37, updated: 'Yesterday, 5:09 am', tone: 'blue' },
	{ id: 'ai', name: 'Machine Learning', issued: 22, updated: 'Yesterday, 10:44 am', tone: 'purple' }
];

export const certificates: Certificate[] = [
	{ id: 'TC-2041', recipient: 'Aisha Rahman', email: 'aisha@example.com', program: 'Web Development', issuedAt: '2 min ago', issuedBy: 'Me', status: 'Issued' },
	{ id: 'TC-2040', recipient: 'Ahmad Khalid', email: 'ahmad@example.com', program: 'Data Science', issuedAt: '5 hours ago', issuedBy: 'Ahmad', status: 'Issued' },
	{ id: 'TC-2039', recipient: 'Omar Faris', email: 'omar@example.com', program: 'UI/UX Design', issuedAt: 'Yesterday, 2:20 pm', issuedBy: 'Omar', status: 'Draft' },
	{ id: 'TC-2038', recipient: 'Sara Nair', email: 'sara@example.com', program: 'Cloud Computing', issuedAt: 'Yesterday, 9:30 pm', issuedBy: 'Me', status: 'Issued' },
	{ id: 'TC-2037', recipient: 'Hana Yusuf', email: 'hana@example.com', program: 'Cyber Security', issuedAt: 'Yesterday, 5:09 am', issuedBy: 'Hana', status: 'Revoked' }
];
