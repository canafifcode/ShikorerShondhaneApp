// Hand-written for now. Once the Supabase project exists, replace with:
//   npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts

export type UserRole = "member" | "admin";
export type MemberStatus = "pending" | "approved" | "blocked";
export type Gender = "male" | "female" | "other";
export type RelationshipType = "parent_of" | "spouse_of";
export type MediaType = "image" | "video";
export type MediaStatus = "pending" | "approved" | "rejected";
export type EventStatus = "upcoming" | "ongoing" | "ended";

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  status: MemberStatus;
  is_super_admin: boolean;
  person_id: string | null;
  created_at: string;
};

export type Person = {
  id: string;
  full_name: string;
  full_name_bn: string | null;
  nickname: string | null;
  gender: Gender | null;
  birth_date: string | null;
  death_date: string | null;
  is_deceased: boolean;
  bio: string | null;
  photo_path: string | null;
  branch_id: string | null;
};

export type Relationship = {
  id: string;
  person_a: string;
  person_b: string;
  type: RelationshipType;
};

export type FamilyEvent = {
  id: string;
  slug: string;
  title: string;
  title_bn: string | null;
  year: number;
  event_date: string | null;
  location: string | null;
  description: string | null;
  cover_path: string | null;
  status: EventStatus;
  uploads_open: boolean;
  started_at: string | null;
  ended_at: string | null;
};

export type Branch = {
  id: string;
  name: string;
  name_bn: string | null;
  description: string | null;
  root_person_id: string | null;
};

export type Media = {
  id: string;
  event_id: string;
  uploader_id: string | null;
  type: MediaType;
  storage_path: string;
  caption: string | null;
  status: MediaStatus;
  created_at: string;
};
