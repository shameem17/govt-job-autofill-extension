export interface Profile {
  id: string;
  data: Record<string, unknown>;
}
export interface Vault {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
  iterations: number;
}
export interface VaultData {
  schemaVersion: 1;
  profiles: Profile[];
}