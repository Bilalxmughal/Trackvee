import 'react-native-svg';
import 'phosphor-react-native';

declare module 'react-native-svg' {
  interface SvgProps {
    className?: string;
  }
}

declare module 'phosphor-react-native' {
  interface IconProps {
    className?: string;
  }
}
