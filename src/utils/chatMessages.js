import {
  collection,
  doc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export async function appendProposalMessage(proposalId, message, proposalUpdates = {}) {
  const proposalRef = doc(db, 'proposals', proposalId);
  const messageRef = doc(collection(proposalRef, 'messages'));
  const batch = writeBatch(db);

  batch.set(messageRef, message);
  batch.update(proposalRef, {
    ...proposalUpdates,
    lastMessage: message,
  });
  await batch.commit();

  return message;
}
