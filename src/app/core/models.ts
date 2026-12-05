import { Timestamp } from '@angular/fire/firestore';

/** Single-admin app: only the owner logs in. Farmers/drivers are records, not users. */
export type Role = 'owner';
export type Lang = 'mr' | 'en';
export type SprayStatus = 'planned' | 'done';
export type PaymentType = 'farmer-in' | 'driver-out';
export type PayMode = 'cash' | 'upi' | 'bank';
export type Business = 'spray';

/** Audit fields present on every document. */
export interface Audit {
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy?: string;
  updatedBy?: string;
  business?: Business;
}

export interface WithId {
  id: string;
}

export interface UserProfile extends Audit {
  name: string;
  username: string;
  role: Role;
  lang: Lang;
  active: boolean;
  /** Extra admin (given by an admin). The MAIN admin is settings/setup.ownerUid. */
  admin?: boolean;
}

export interface Farmer extends Audit {
  name: string;
  nameLower: string;
  village: string;
  villageLower: string;
  mobile: string;
}

export interface Driver extends Audit {
  name: string;
  mobile: string;
  active?: boolean;
}

export interface Plot extends Audit {
  farmerId: string;
  name: string;
  plants: number;
  rowFt: number;
  plantFt: number;
  gunthaDirect: number | null;
  /** Date of the latest Done spray ('YYYY-MM-DD'). */
  lastSprayDate?: string | null;
  /** lastSprayDate + repeatDays of that spray. */
  nextDue?: string | null;
}

export interface Spray extends Audit {
  farmerId: string;
  farmerName: string;
  village: string;
  plotId: string;
  plotName: string;
  driverId: string | null;
  driverName: string;
  date: string;
  seasonId: string;
  plants: number;
  guntha: number;
  rate: number;
  amount: number;
  driverRate: number;
  driverAmount: number;
  water: number;
  repeatDays: number;
  medicine: string;
  note: string;
  status: SprayStatus;
  doneAt: Timestamp | null;
  doneBy: string | null;
}

export interface Payment extends Audit {
  type: PaymentType;
  personId: string;
  personName: string;
  date: string;
  seasonId: string;
  amount: number;
  mode: PayMode;
  note: string;
}

export interface Season extends Audit {
  name: string;
  start: string;
  end: string | null;
  status: 'open' | 'closed';
}

export interface Rates {
  rate: number;
  driverRate: number;
  sqftPerGuntha: number;
  waterMult: number;
  waterFactor: number;
  pumpExtra: number;
  repeatDays: number;
}

export interface AppSettings extends Audit {
  ownerUid: string;
  businessName: string;
  ownerMobile: string;
  upiId: string;
}

export const DEFAULT_RATES: Rates = {
  rate: 45,
  driverRate: 5,
  sqftPerGuntha: 1089,
  waterMult: 4,
  waterFactor: 0.025,
  pumpExtra: 5,
  repeatDays: 7,
};

export type Doc<T> = T & WithId;
