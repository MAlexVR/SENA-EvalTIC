import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      instructorId: string;
      isAdmin: boolean;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    instructorId: string;
    isAdmin: boolean;
    /** Fingerprint of the password the session was opened with */
    huella?: string;
  }
}
