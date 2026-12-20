import { getPrisma } from "@memori-abadi/database";
import { provisionOrganizationAccount } from "./provision";

function readArg(name: string): string {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : "";
}

function readEnv(name: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : "";
}

const email = readArg("email") || readEnv("PROVISION_EMAIL");
const password = readEnv("PROVISION_PASSWORD");
const name = readArg("name") || readEnv("PROVISION_NAME");
const role = readArg("role") || readEnv("PROVISION_ROLE") || "VIEWER";

const result = await provisionOrganizationAccount({
  email,
  password,
  name,
  role,
});

if (!result.ok) {
  if (result.error === "invalid_email") {
    console.error("Provide a valid --email or PROVISION_EMAIL.");
  } else if (result.error === "invalid_password") {
    console.error("PROVISION_PASSWORD does not meet the password policy.");
  } else if (result.error === "organization_missing") {
    console.error("Run org bootstrap before provisioning accounts.");
  } else if (result.error === "owner_role_forbidden") {
    console.error("Additional accounts cannot be assigned OWNER.");
  } else {
    console.error("Account provisioning could not be completed.");
  }
  await getPrisma().$disconnect();
  process.exit(1);
}

console.info(
  `Account provisioned (email=${result.user.email}, role=${result.membership.role}, userCreated=${result.userCreated}, membershipCreated=${result.membershipCreated}).`,
);

await getPrisma().$disconnect();
