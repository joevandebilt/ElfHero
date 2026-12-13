using Assets.Scripts.Models.Events;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Assets.Scripts.Controllers.Static
{
    public class PlayerController : SingletonBehaviour<PlayerController>
    {
        private GameControls _controls;

        private void Awake()
        {
            _controls = new GameControls();

            _controls.Gameplay.Enable();
            foreach (var action in _controls.Gameplay.Get().actions)
            {
                //action.Enable();
                Debug.Log($"{action.name} enabled: {action.enabled}, bindings: {action.bindings.Count}");
            }

            _controls.Gameplay.Lane1.performed += Lane1_performed;
            _controls.Gameplay.Lane2.performed += Lane2_performed;
            _controls.Gameplay.Lane3.performed += Lane3_performed;
            _controls.Gameplay.Lane4.performed += Lane4_performed;

            
        }

        private void Lane1_performed(InputAction.CallbackContext obj) => sendLaneEvent('A');
        private void Lane2_performed(InputAction.CallbackContext obj) => sendLaneEvent('D');
        private void Lane3_performed(InputAction.CallbackContext obj) => sendLaneEvent('L');
        private void Lane4_performed(InputAction.CallbackContext obj) => sendLaneEvent('R');

        private void sendLaneEvent(char Id)
        {
            Debug.Log($"Lane {Id} performed");
            EventController.instance.Dispatch(new LaneTriggerEvent(Id));
        }


        // Use this for initialization
        void Start()
        {

        }

        // Update is called once per frame
        void Update()
        {

        }

        private void OnDestroy()
        {
            _controls.Gameplay.Disable();
            _controls.Dispose();
        }
    }
}