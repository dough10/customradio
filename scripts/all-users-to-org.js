import { WorkOS } from '@workos-inc/node';

const workos = new WorkOS(process.env.WORKOS_API_KEY);
const TARGET_ORG_ID = 'org_01MA9WVH3N4JWFPPAE85WYWDB0'; // Your new org ID

async function addAllUsersToOrg() {
  let after = undefined;

  do {
    const response = await workos.userManagement.listUsers({
      limit: 100,
      after,
    });

    for (const user of response.data) {
      try {
        await workos.userManagement.createOrganizationMembership({
          organizationId: TARGET_ORG_ID,
          userId: user.id,
          roleSlug: 'member',
        });
        console.log(`Added ${user.email} to org.`);
      } catch (error) {
        console.error(`Failed for ${user.email}:`, error.message);
      }
    }

    after = response.listMetadata?.after;
  } while (after);
}

addAllUsersToOrg();
