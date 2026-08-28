import { Application, DocumentItem, Message, Scheme, User } from '../types';
export const user: User = { name: 'Aayush', language: 'Gujarati', location: 'Ahmedabad' };
export const schemes: Scheme[] = [
  { id: '1', title: 'Post-Matric Scholarship', description: 'Support for continuing education and study materials.', match: 94, deadline: '12 days left', missing: 'Income Certificate', category: 'Education' },
  { id: '2', title: 'Education Assistance Scheme', description: 'A little help for the next step in your learning journey.', match: 87, deadline: '28 days left', missing: 'School identity proof', category: 'Support' },
  { id: '3', title: 'Student Support Program', description: 'Explore resources matched to your family context.', match: 78, deadline: 'Open year-round', missing: 'Nothing missing', category: 'Opportunity' },
];
export const applications: Application[] = [
  { id: '1', title: 'Scholarship application', step: 3, totalSteps: 5, status: 'in-progress', next: 'Income verification' },
  { id: '2', title: 'Document verification', step: 1, totalSteps: 3, status: 'attention', next: 'Upload clearer scan' },
  { id: '3', title: 'Service request', step: 5, totalSteps: 5, status: 'completed', next: 'Completed 2 days ago' },
];
export const documents: DocumentItem[] = [
  { id: '1', title: 'Income Certificate', status: 'Verified', expiry: '24 Mar 2027', detail: 'Ready to use' },
  { id: '2', title: 'School identity proof', status: 'Needs review', expiry: '18 Aug 2027', detail: 'One detail needs attention' },
  { id: '3', title: 'Address proof', status: 'Missing', detail: 'Needed for 2 recommendations' },
];
export const recentMessages: Message[] = [
  { id: '1', text: 'Mere liye koi scholarship hai?', author: 'user', kind: 'text' },
  { id: '2', text: 'I found 3 opportunities that look relevant to you.', author: 'vaani', kind: 'action' },
];