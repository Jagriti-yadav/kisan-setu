import bcrypt from 'bcryptjs';

const operatorDetails = {
  name: 'Demo Operator',
  email: 'operator@kisansetu.demo',
  phone: '9999999991',
  password: 'Operator@123',
};

async function findMeerutCentre(ProcurementCentre) {
  const namedCentres = await ProcurementCentre.find({
    name: /^Meerut(?: Procurement)? Centre$/i,
    state: /^Uttar Pradesh$/i,
    isActive: true,
  }).limit(2);
  if (namedCentres.length === 1) return namedCentres[0];
  if (namedCentres.length > 1) {
    throw new Error('More than one active Meerut Procurement Centre matched the seed account');
  }

  const districtCentres = await ProcurementCentre.find({
    district: /^Meerut$/i,
    state: /^Uttar Pradesh$/i,
    isActive: true,
  }).limit(2);
  if (districtCentres.length !== 1) {
    throw new Error(
      districtCentres.length === 0
        ? 'No active Meerut Procurement Centre found'
        : 'More than one active procurement centre was found in Meerut',
    );
  }
  return districtCentres[0];
}

async function main() {
  const { env } = await import('../config/env.js');
  if (env.nodeEnv === 'production') {
    throw new Error('The development Operator account cannot be seeded in production');
  }

  const [{ connectDatabase, disconnectDatabase }, { User }, { OperatorAssignment }, { ProcurementCentre }] =
    await Promise.all([
      import('../config/db.js'),
      import('../models/User.js'),
      import('../models/OperatorAssignment.js'),
      import('../models/ProcurementCentre.js'),
    ]);

  try {
    await connectDatabase();
    const centre = await findMeerutCentre(ProcurementCentre);
    const existingByEmail = await User.findOne({ email: operatorDetails.email });
    const existingByPhone = await User.findOne({ phone: operatorDetails.phone });

    if (existingByEmail && existingByEmail.role !== 'operator') {
      throw new Error('The demo Operator email already belongs to a non-operator account');
    }
    if (existingByPhone && !existingByPhone._id.equals(existingByEmail?._id)) {
      throw new Error('The demo Operator phone already belongs to another account');
    }

    const passwordHash = await bcrypt.hash(operatorDetails.password, 10);
    const operator = await User.findOneAndUpdate(
      { email: operatorDetails.email },
      {
        $set: {
          name: operatorDetails.name,
          phone: operatorDetails.phone,
          passwordHash,
          role: 'operator',
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    );

    await OperatorAssignment.updateOne(
      { operator: operator._id, centre: centre._id },
      {
        $set: { status: 'active' },
        $setOnInsert: { operator: operator._id, centre: centre._id, isPrimary: false },
      },
      { upsert: true, runValidators: true },
    );
    console.log(`Demo Operator is ready and assigned to ${centre.name}.`);
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
