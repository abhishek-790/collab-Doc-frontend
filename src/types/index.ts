export interface User {
  id: string;
  _id?: string;
  username: string;
  email: string;
  avatar: string;
}

export interface Collaborator {
  user: User;
  permission: 'read' | 'write';
  addedAt: string;
}

export interface Document {
  _id: string;
  title: string;
  content: string;
  owner: User;
  collaborators: Collaborator[];
  isPublic: boolean;
  lastEditedBy?: User;
  createdAt: string;
  updatedAt: string;
}

export interface Version {
  _id: string;
  document: string;
  content: string;
  title: string;
  versionNumber: number;
  createdBy: User;
  description: string;
  createdAt: string;
}

export interface ActiveUser {
  id: string;
  username: string;
  avatar: string;
  socketId: string;
}
