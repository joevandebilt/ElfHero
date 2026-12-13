using Assets.Scripts.Objects;
using System.Collections.Generic;

namespace Assets.Scripts
{
    [System.Serializable]
    public class Level
    {
        public string Source;
        public int Track;
        public string TrackName;
        public double Window;
        public List<MappedPitch> PitchMap;
        public List<Note> Notes;
    }


    [System.Serializable]
    public class MappedPitch
    {
        public string Pitch;
        public string Combo;
    }

    [System.Serializable]
    public class Note
    {
        public double Time;
        public string Combo;
        public double Duration;
    }

    public class BeatMap : Note
    {
        public int Index;
        public List<Present> Presents;
    }
}