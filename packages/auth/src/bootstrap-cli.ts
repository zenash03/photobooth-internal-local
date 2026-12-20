import { bootstrapMemoriAbadiOrganization } from "./bootstrap";
import { getPrisma } from "@memori-abadi/database";

function readEnv(name: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : "";
}

const result = await bootstrapMemoriAbadiOrganization({
  ownerEmail: readEnv("INITIAL_OWNER_EMAIL"),
  ownerPassword: readEnv("INITIAL_OWNER_PASSWORD"),
  ownerName: readEnv("INITIAL_OWNER_NAME"),
});

if (!result.ok) {
  if (result.error === "invalid_owner_email") {
    console.error("Set INITIAL_OWNER_EMAIL to a valid email address.");
  } else if (result.error === "owner_password_required") {
    console.error(
      "Owner account does not exist. Set INITIAL_OWNER_PASSWORD to provision it.",
    );
  } else if (result.error === "invalid_password") {
    console.error(
      "INITIAL_OWNER_PASSWORD does not meet the password policy.",
    );
  } else {
    console.error("Bootstrap could not be completed.");
  }
  await getPrisma().$disconnect();
  process.exit(1);
}

console.info(
  `MemoriAbadi organization ready (slug=${result.organization.slug}, created=${result.organizationCreated}).`,
);
console.info(
  `Owner membership ready (email=${result.owner.email}, userCreated=${result.ownerCreated}, membershipCreated=${result.membershipCreated}).`,
);

await getPrisma().$disconnect();
