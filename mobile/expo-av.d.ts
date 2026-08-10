declare module "expo-av" {
  export const Audio: {
    setAudioModeAsync: (mode: Record<string, unknown>) => Promise<void>;
    Sound: {
      createAsync: (
        source: { uri: string },
        initialStatus?: Record<string, unknown>,
      ) => Promise<{
        sound: {
          unloadAsync: () => Promise<void>;
          setOnPlaybackStatusUpdate: (
            callback: (status: {
              isLoaded: boolean;
              didJustFinish?: boolean;
            }) => void,
          ) => void;
        };
      }>;
    };
  };
}
