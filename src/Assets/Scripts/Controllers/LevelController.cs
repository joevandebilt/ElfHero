using Assets.Scripts;
using Assets.Scripts.Controllers;
using Assets.Scripts.Models.Events;
using Assets.Scripts.Objects;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

public class LevelController : MonoBehaviour
{
    string NoteMap;
    private Level loadedLevel;

    List<BeatMap> Beats = new();

    public float travelTime = 2f;       // seconds from belt start to elves
    public float spawnLead = 0.1f;

    private int Streak;
    private long Score;

    void Start()
    {
        NoteMap = @"D:\Unity-Projects\Elf-Hero\level_editor\json\Jingle bells.json";
        if (File.Exists(NoteMap))
            loadedLevel = JsonUtility.FromJson<Level>(File.ReadAllText(NoteMap));

        int index = 0;
        foreach(var note in loadedLevel.Notes)
        {
            var beat = note as BeatMap;
            beat.Index = index++;
            beat.Presents = beat.Combo.Select(lane =>
            {
                return new Present { Lane = lane, BeatIndex = index };
            }).ToList();
            Beats.Add(beat);
        }

        EventController.instance.RegisterListener<NoteHitEvent>(HandleNoteHit);
        EventController.instance.RegisterListener<NoteMissedEvent>(HandleNoteMiss);

        Streak = 0;
        Score = 0;
    }

    private void HandleNoteHit(NoteHitEvent @event)
    {
        @event.Present.Hit();
        Score = Score + (Mathf.RoundToInt(100 * @event.Precision) * Streak++);

        var beat = Beats.Single(b => b.Index == @event.Present.BeatIndex);
        if (beat.Presents.All(p => p.IsFinished()))
        {
            //Play the actual note of the song
        }
    }

    private void HandleNoteMiss(NoteMissedEvent @event)
    {
        Streak = 0;
    }

    void Update()
    {
        
    }
}
