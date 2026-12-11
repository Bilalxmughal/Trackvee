import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { VehicleAlertsPanel } from '../../../src/components/VehicleAlertsPanel';
import { usePortalPermissions } from '../../../src/auth/PortalPermissionsProvider';
import { View } from 'react-native';
import { TrackveeIndicator as ActivityIndicator } from '../../../src/components/TrackveeLoader';
import { useTheme } from '../../../src/hooks/useTheme';

export default function VehicleAlertsRoute() {
  const { imei } = useLocalSearchParams<{ imei: string }>();
  const t = useTheme();
  const { canDo, loading } = usePortalPermissions();
  useEffect(() => { if (!loading && !canDo('alerts')) router.back(); }, [canDo, loading]);
  if (loading || !canDo('alerts')) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}><ActivityIndicator color={t.red}/></View>;
  return <VehicleAlertsPanel visible fullScreen imei={imei} onClose={() => router.back()} />;
}
