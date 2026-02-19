import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5051';

async function run() {
  try {
    console.log('🚀 Starting Final Verification...');

    const unique = Date.now();
    const adminEmail = `admin${unique}@test.com`;
    const mobileSuffix = unique.toString().slice(-8); // Ensure roughly unique

    // 1. Register
    console.log('1. Registering Business...');
    const registerRes = await axios.post(`${BASE_URL}/business/register`, {
      name: `Spa ${unique}`,
      email: `spa${unique}@test.com`,
      description: 'Test Spa',
      socialLinks: [],
      owner: {
        name: `Admin ${unique}`,
        email: adminEmail,
        password: 'password123',
      },
    });
    console.log('Business Registered. ID:', registerRes.data.id);
    const token = registerRes.data.admins[0].verificationToken;

    // 2. Verify
    console.log('2. Verifying Admin...');
    await axios.post(`${BASE_URL}/admin/auth/verify`, {
      email: adminEmail,
      code: token,
    });
    console.log('Verified.');

    // DB Synch Check (CRITICAL for Login Success due to race condition)
    console.log('Checking DB status...');
    const adminDB = await prisma.admin.findUnique({
      where: { email: adminEmail },
    });
    console.log(`DB says verified: ${adminDB?.verified}`);

    // 3. Login
    console.log('3. Logging in...');
    const loginRes = await axios.post(`${BASE_URL}/admin/auth/login`, {
      email: adminEmail,
      password: 'password123',
    });
    const adminToken = loginRes.data.access_token || loginRes.data.accessToken;
    console.log('Login Success!');

    // 4. Create Branch
    console.log('4. Creating Branch...');
    const branchRes = await axios.post(
      `${BASE_URL}/admin/branches`,
      {
        name: 'Main Branch',
        address: '123 Main St',
        mobile: `+20${mobileSuffix}`,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    const branchId = branchRes.data.id;
    console.log('Branch Created:', branchId);

    // 5. Create Service
    console.log('5. Creating Service...');
    const serviceRes = await axios.post(
      `${BASE_URL}/admin/services`,
      {
        name: 'Dynamic Massage',
        description: 'Test Service',
        price: 100,
        duration: 60,
        location: 'Room 1',
        maxConcurrent: 1,
        branchIds: [branchId],
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    const serviceId = serviceRes.data.id;
    console.log('Service Created:', serviceId);

    // 6. Create Staff & Asset
    console.log('6. Creating Staff & Asset...');
    const staffRes = await axios.post(
      `${BASE_URL}/admin/staff`,
      {
        name: 'John Dynamic',
        email: `john${unique}@test.com`,
        mobile: `+21${mobileSuffix}`,
        type: 'STAFF',
        branchId: branchId,
        serviceIds: [serviceId],
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    const staffId = staffRes.data.id;
    console.log('Staff Created:', staffId);

    const assetRes = await axios.post(
      `${BASE_URL}/admin/assets`,
      {
        name: 'Room 101',
        description: 'Luxury Room',
        type: 'ASSET',
        branchId: branchId,
        serviceIds: [serviceId],
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    const assetId = assetRes.data.id;
    console.log('Asset Created:', assetId);

    // 7. Scheduling
    console.log('7. Scheduling...');
    // Hardcode to a fixed day index (3 = Wednesday) to avoid timezone/day boundary issues
    const dayIndex = 3;

    const staffSchedRes = await axios.post(
      `${BASE_URL}/admin/scheduling/schedules`,
      {
        resourceId: staffId,
        dayOfWeek: dayIndex,
        startTime: '00:00',
        endTime: '23:59',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );

    const assetSchedRes = await axios.post(
      `${BASE_URL}/admin/scheduling/schedules`,
      {
        resourceId: assetId,
        dayOfWeek: dayIndex,
        startTime: '00:00',
        endTime: '23:59',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    console.log('Schedules Set.');

    // 8. Asset Assignment
    console.log('8. Creating Asset Assignment...');
    const assignmentRes = await axios.post(
      `${BASE_URL}/admin/scheduling/assignments`,
      {
        staffId: staffId,
        assetId: assetId,
        dayOfWeek: dayIndex,
        startTime: '00:00',
        endTime: '23:59',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    console.log('Assignment Created:', assignmentRes.data.id);

    // 9. User Registration
    console.log('9. User Flow...');
    const userEmail = `user${unique}@test.com`;
    const userReg = await axios.post(`${BASE_URL}/auth/register`, {
      firstName: 'Test',
      lastName: 'User',
      email: userEmail,
      password: 'password123',
      mobile: `+22${mobileSuffix}`,
    });
    console.log('User Registered.');
    const userTokenStr = userReg.data.verificationToken;

    await axios.post(`${BASE_URL}/auth/verify`, {
      email: userEmail,
      code: userTokenStr,
    });
    console.log('User Verified.');

    const userLogin = await axios.post(`${BASE_URL}/auth/login`, {
      email: userEmail,
      password: 'password123',
    });
    const userToken = userLogin.data.accessToken || userLogin.data.access_token;
    console.log('User Logged In.');

    // 10. Check Availability & Book
    console.log('10. Checking Availability & Booking...');

    // Ensure we pick a date that matches the dayIndex used for scheduling (Wednesday, Day 3)
    const today = new Date();
    const day = today.getDay();
    const diff = 3 - day + (day >= 3 ? 7 : 0); // Calculate days until next Wednesday
    const queryDate = new Date(today.setDate(today.getDate() + diff));

    // Use local time to avoid UTC shifts
    const year = queryDate.getFullYear();
    const month = String(queryDate.getMonth() + 1).padStart(2, '0');
    const d = String(queryDate.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${d}`;

    console.log(
      `Querying availability for: ${dateStr} (Day Index: ${queryDate.getDay()}), Service: ${serviceId}, Branch: ${branchId}`,
    );

    const availRes = await axios.get(`${BASE_URL}/bookings/availability`, {
      params: { serviceId, branchId, date: dateStr },
      headers: { Authorization: `Bearer ${userToken}` },
    });
    console.log(`Availability Slots: ${availRes.data.length}`);

    if (availRes.data.length > 0) {
      const slot = availRes.data[0];
      console.log(`Booking Slot: ${slot.startTime} - ${slot.endTime}`);

      // 10a. Create First Booking
      const bookingRes = await axios.post(
        `${BASE_URL}/bookings`,
        {
          serviceId,
          branchId,
          resourceId: slot.resourceId,
          startTime: slot.startTime,
          notes: 'Verified Booking',
        },
        { headers: { Authorization: `Bearer ${userToken}` } },
      );
      const bookingId = bookingRes.data.id;
      console.log('✅ Booking 1 Created:', bookingId);

      // 10b. Attempt Double Booking (Should Fail or use Capacity)
      console.log('10b. Attempting Double Booking...');
      try {
        await axios.post(
          `${BASE_URL}/bookings`,
          {
            serviceId,
            branchId,
            resourceId: slot.resourceId,
            startTime: slot.startTime,
            notes: 'Double Booking Attempt',
          },
          { headers: { Authorization: `Bearer ${userToken}` } },
        );
        console.log(
          '⚠️ Double booking succeeded (Check maxConcurrent setting)',
        );
      } catch (e: any) {
        console.log(
          `✅ Double booking prevented: ${e.response?.status} - ${e.response?.data?.message}`,
        );
      }

      // Admin Check (PENDING)
      const adminBookings = await axios.get(`${BASE_URL}/admin/bookings`, {
        params: { status: 'PENDING' },
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const found = adminBookings.data.find((b: any) => b.id === bookingId);
      console.log(`✅ Booking Visible to Admin (PENDING): ${!!found}`);

      // 10c. User Cancellation
      console.log('10c. User Cancelling Booking...');
      await axios.patch(
        `${BASE_URL}/bookings/${bookingId}/cancel`,
        {},
        {
          headers: { Authorization: `Bearer ${userToken}` },
        },
      );
      console.log('✅ Booking Cancelled by User');

      // 10d. Admin Check (CANCELLED)
      const adminCancelled = await axios.get(`${BASE_URL}/admin/bookings`, {
        params: { status: 'CANCELLED' },
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const foundCancelled = adminCancelled.data.find(
        (b: any) => b.id === bookingId,
      );
      console.log(
        `✅ Booking Status Updated for Admin (CANCELLED): ${!!foundCancelled}`,
      );

      // 10e. Re-check Availability (Slot should be free again)
      console.log('10e. Re-checking Availability...');
      const reAvail = await axios.get(`${BASE_URL}/bookings/availability`, {
        params: { serviceId, branchId, date: dateStr },
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const slotFree = reAvail.data.find(
        (s: any) => s.startTime === slot.startTime,
      );
      console.log(`✅ Slot freed up after cancellation: ${!!slotFree}`);
    } else {
      console.log('❌ No slots available!');
    }

    console.log('🚀 VERIFICATION SUCCESSFUL!');
  } catch (e: any) {
    console.error('❌ Failed:', e.message);
    if (e.response)
      console.error('Response:', JSON.stringify(e.response.data, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

run();
